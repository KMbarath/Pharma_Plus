import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { motion, useReducedMotion } from 'framer-motion'
import ArrowLeft from 'lucide-react/icons/arrow-left'
import ArrowLeftRight from 'lucide-react/icons/arrow-left-right'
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
import CreditCard from 'lucide-react/icons/credit-card'
import Settings from 'lucide-react/icons/settings'
import Pencil from 'lucide-react/icons/pencil'
import Trash2 from 'lucide-react/icons/trash-2'
import ShieldCheck from 'lucide-react/icons/shield-check'
import Store from 'lucide-react/icons/store'
import Tag from 'lucide-react/icons/tag'
import type { LucideIcon } from 'lucide-react'
import { BrowserRouter, Navigate, NavLink, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Capacitor, type PluginListenerHandle } from '@capacitor/core'
import { PushNotifications } from '@capacitor/push-notifications'
import { customerText, supportedCustomerLocales, type CustomerLocale } from './i18n'
import type { OwnerSalesPoint } from './OwnerSalesChart'
import type { OwnerNavigationItem } from './owner/contracts'
import { formatOwnerCurrency, formatOwnerDate } from './owner/format'
import { OwnerApplicationShell } from './owner/layout/OwnerApplicationShell'
import './ReferenceDesign.css'
import './owner/owner.css'

const OwnerSalesChart = lazy(() => import('./OwnerSalesChart'))
const MEDICINE_IDENTIFIER_PATTERN = '[A-Za-z0-9][A-Za-z0-9._\\x2f\\x2d]*'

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
  catalogueProductId?: number | null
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
  mrp: number | null
  stock: number
  availableQuantity: number
  availableStock?: number
  reorderLevel: number
  expiry: string | null
  nextBatchExpiry?: string | null
  sku: string | null
  genericName: string | null
  composition: string | null
  barcode: string | null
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
  manufacturingDate: string | null
  expiryDate: string | null
  receivedAt: string
  isExpired: boolean
  isSellable: boolean
}

type OwnerInventorySummary = {
  totalMedicines: number
  activeMedicines: number
  physicalStock: number
  sellableUnits: number
  reservedStock: number
  lowStock: number
  outOfStock: number
  expiringMedicines: number
  expiredMedicines: number
  expiringBatches30Days: number
  expiredUnits: number
  inventoryPurchaseValueKnown: number
  unitsWithoutKnownPurchaseCost: number
  potentialSalesValue: number
}

const ownerInventorySummaryFields: (keyof OwnerInventorySummary)[] = [
  'totalMedicines',
  'activeMedicines',
  'physicalStock',
  'sellableUnits',
  'reservedStock',
  'lowStock',
  'outOfStock',
  'expiringMedicines',
  'expiredMedicines',
  'expiringBatches30Days',
  'expiredUnits',
  'inventoryPurchaseValueKnown',
  'unitsWithoutKnownPurchaseCost',
  'potentialSalesValue',
]

function isOwnerInventorySummary(value: unknown): value is OwnerInventorySummary {
  return typeof value === 'object' && value !== null &&
    ownerInventorySummaryFields.every((field) => {
      const fieldValue = Reflect.get(value, field)
      return typeof fieldValue === 'number' && Number.isFinite(fieldValue)
    })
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

type DemoSupplierReceipt = {
  id: number
  receiptNumber: string
  supplierInvoiceNumber: string
  receivedAt: string
  itemCount: number
  total: number
}

type DemoSupplierPurchaseOrder = {
  id: number
  orderNumber: string
  supplierId: number
  status: 'submitted' | 'ordered' | 'partially_received' | 'received'
  createdAt: string
  total: number
  lines: Array<{ medicineName: string; orderedQuantity: number; receivedQuantity: number }>
  receipts: DemoSupplierReceipt[]
}

const DEMO_SUPPLIERS: SupplierRecord[] = [
  {
    id: 9201,
    name: 'Sample Medical Supply',
    contactName: 'Priya Raman',
    phone: '+91 00000 92001',
    email: 'orders@sample-medical.example',
    address: 'Unit 14, Demo Pharma Park, Guindy, Chennai 600032',
    gstin: 'DEMO-GSTIN-9201',
    isActive: true,
  },
  {
    id: 9202,
    name: 'Olive Wholesale',
    contactName: 'Arun Dev',
    phone: '+91 00000 92002',
    email: 'sales@olive-wholesale.example',
    address: '28 Sample Market Road, T. Nagar, Chennai 600017',
    gstin: 'DEMO-GSTIN-9202',
    isActive: true,
  },
  {
    id: 9203,
    name: 'Greenridge Pharma Traders',
    contactName: 'Meera Nair',
    phone: '+91 00000 92003',
    email: 'care@greenridge-traders.example',
    address: '5 Test Industrial Estate, Ambattur, Chennai 600058',
    gstin: 'DEMO-GSTIN-9203',
    isActive: false,
  },
]

const DEMO_SUPPLIER_PURCHASE_ORDERS: DemoSupplierPurchaseOrder[] = [
  {
    id: 9401,
    orderNumber: 'PO-DEMO-104',
    supplierId: 9201,
    status: 'partially_received',
    createdAt: '2026-12-02',
    total: 6840,
    lines: [
      { medicineName: 'DEMO Vitamin C 500 mg', orderedQuantity: 48, receivedQuantity: 24 },
      { medicineName: 'DEMO Daily Multivitamin', orderedQuantity: 24, receivedQuantity: 0 },
    ],
    receipts: [{
      id: 9502,
      receiptNumber: 'GRN-DEMO-202',
      supplierInvoiceNumber: 'SMS-INV-202',
      receivedAt: '2026-12-03',
      itemCount: 1,
      total: 1800,
    }],
  },
  {
    id: 9402,
    orderNumber: 'PO-DEMO-103',
    supplierId: 9202,
    status: 'submitted',
    createdAt: '2026-12-03',
    total: 4320,
    lines: [{ medicineName: 'DEMO Oral Rehydration Sachet', orderedQuantity: 120, receivedQuantity: 0 }],
    receipts: [],
  },
  {
    id: 9403,
    orderNumber: 'PO-DEMO-098',
    supplierId: 9201,
    status: 'received',
    createdAt: '2026-11-27',
    total: 5120,
    lines: [
      { medicineName: 'DEMO First Aid Dressing Kit', orderedQuantity: 32, receivedQuantity: 32 },
      { medicineName: 'DEMO Syringe 5 ml', orderedQuantity: 160, receivedQuantity: 160 },
    ],
    receipts: [{
      id: 9501,
      receiptNumber: 'GRN-DEMO-198',
      supplierInvoiceNumber: 'SMS-INV-198',
      receivedAt: '2026-11-29',
      itemCount: 2,
      total: 5120,
    }],
  },
]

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
  medicineIds: number[]
}

type MedicineForm = {
  catalogueProductId: number | null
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
  composition: string
  manufacturer: string
  barcode: string
  mrp: string
  purchasePrice: string
  manufacturingDate: string
  batchNumber: string
  gstRate: string
  hsnCode: string
  prescriptionRequired: boolean
  description: string
  imageUrl: string
}

type MedicineIdentityPrefill = Partial<Pick<MedicineForm,
  'name' | 'brandName' | 'category' | 'strength' | 'dosageForm' | 'packQuantity' |
  'packUnit' | 'genericName' | 'composition' | 'manufacturer' | 'prescriptionRequired'
>>

type StockReceiptForm = {
  supplierName: string
  batchNumber: string
  quantityReceived: string
  purchasePrice: string
  manufacturingDate: string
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

type PrescriptionReviewAccess = {
  reviewAuthorized: boolean
  restrictionReason: string | null
  secureDocumentUploadsAvailable: boolean
  secureDocumentUploadsBlocker: string | null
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
  deliveryAvailable: boolean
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
  deliveryAvailable: boolean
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
  type: 'order_placed' | 'order_status' | 'refill_reminder' | 'stock_available' | 'enquiry_reply' | 'subscription_review'
  title: string
  message: string
  referenceType: 'sales_order' | 'medicine' | 'medicine_enquiry' | 'subscription_payment_request'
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

const ownerTextScaleOptions = [
  { label: 'Small', value: 0.9 },
  { label: 'Medium', value: 1 },
  { label: 'Large', value: 1.1 },
] as const

type OwnerAppearance = 'system' | 'light' | 'dark'

const ownerAppearanceOptions: Array<{ label: string; value: OwnerAppearance }> = [
  { label: 'System', value: 'system' },
  { label: 'Light', value: 'light' },
  { label: 'Dark', value: 'dark' },
]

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

type AddressSuggestion = Pick<AddressForm, 'locality' | 'city' | 'state' | 'postalCode'>
const MAX_ADDRESS_LOOKUP_ACCURACY_METERS = 250

const getAddressSuggestion = async (latitude: number, longitude: number): Promise<AddressSuggestion> => {
  if (
    !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
    !Number.isFinite(longitude) || longitude < -180 || longitude > 180
  ) {
    throw new Error('Valid GPS coordinates are required.')
  }

  const url = new URL('https://api.bigdatacloud.net/data/reverse-geocode-client')
  url.search = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    localityLanguage: 'en',
  }).toString()
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(10000),
  })
  if (!response.ok) throw new Error(`Address lookup returned HTTP ${response.status}.`)

  const result: unknown = await response.json()
  if (typeof result !== 'object' || result === null || Array.isArray(result)) {
    throw new Error('Address lookup returned an invalid response.')
  }
  const data = result as Record<string, unknown>
  const text = (value: unknown) => typeof value === 'string' ? value.trim().slice(0, 120) : ''
  const city = text(data.city) || text(data.locality)
  const locality = text(data.locality)
  const postcode = text(data.postcode) || text(data.postcodes)
  const suggestion: AddressSuggestion = {
    locality: locality === city ? '' : locality,
    city,
    state: text(data.principalSubdivision),
    postalCode: /^[1-9]\d{5}$/.test(postcode) ? postcode : '',
  }
  if (!Object.values(suggestion).some(Boolean)) {
    throw new Error('No address details were found for these coordinates.')
  }
  return suggestion
}

const isAccurateAddressFix = (accuracy: number) =>
  Number.isFinite(accuracy) && accuracy > 0 && accuracy <= MAX_ADDRESS_LOOKUP_ACCURACY_METERS

const addressAccuracyWarning = (accuracy: number) => {
  const reportedAccuracy = Number.isFinite(accuracy) ? `${Math.round(accuracy)} m` : 'unknown'
  return `Your device reports GPS accuracy of ${reportedAccuracy}, which is too coarse for reliable locality and PIN lookup. No new location was applied. Enable precise location in your device settings and allow your browser to access location, or enter the address manually.`
}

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
    return 'Your browser could not determine a location. If using Chrome device emulation, open DevTools > More tools > Sensors and choose a location. On a phone, enable Location Services for this site. Then retry or enter the location manually.'
  }
  return 'Location took too long to respond. Try again or enter an address manually.'
}

const isGeolocationPositionError = (error: unknown): error is GeolocationPositionError =>
  typeof error === 'object' && error !== null &&
  'code' in error && typeof error.code === 'number' &&
  'PERMISSION_DENIED' in error && typeof error.PERMISSION_DENIED === 'number' &&
  'POSITION_UNAVAILABLE' in error && typeof error.POSITION_UNAVAILABLE === 'number' &&
  'TIMEOUT' in error && typeof error.TIMEOUT === 'number'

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

function useLiveNotificationUpdates(
  path: string,
  token: string,
  fetcher: typeof authenticatedApiFetch,
  onUpdate: () => void,
  enabled = true,
) {
  const onUpdateRef = useRef(onUpdate)
  useEffect(() => {
    onUpdateRef.current = onUpdate
  }, [onUpdate])

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    let retryTimer = 0
    let retryDelay = 1000
    let controller: AbortController | null = null

    const connect = async () => {
      controller = new AbortController()
      try {
        const response = await fetcher(path, token, {
          headers: { Accept: 'text/event-stream' },
          signal: controller.signal,
        })
        if (!response.ok || !response.body) throw new Error('Notification event stream is unavailable.')
        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        while (!cancelled) {
          const { value, done } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n')
          const events = buffer.split('\n\n')
          buffer = events.pop() ?? ''
          for (const event of events) {
            const eventName = event.split('\n').find((line) => line.startsWith('event:'))?.slice(6).trim()
            if (eventName === 'ready' || eventName === 'notifications_changed') {
              onUpdateRef.current()
            }
          }
        }
        if (!cancelled) retryDelay = 1000
      } catch {
        if (cancelled || controller.signal.aborted) return
      }
      if (!cancelled) {
        retryTimer = window.setTimeout(() => void connect(), retryDelay)
        retryDelay = Math.min(retryDelay * 2, 30000)
      }
    }

    void connect()
    return () => {
      cancelled = true
      window.clearTimeout(retryTimer)
      controller?.abort()
    }
  }, [enabled, fetcher, path, token])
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
  useLiveNotificationUpdates(`${path}/stream`, token, fetcher, () => { void loadUnreadCount() }, enabled)
  useRetryingPolling(loadUnreadCount, enabled)
  return { unreadCount, error }
}

const nativePushDeviceStorageKey = 'pharma-plus-push-device-instance'

function getNativePushDeviceInstanceId() {
  const saved = localStorage.getItem(nativePushDeviceStorageKey)
  if (saved && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(saved)) {
    return saved
  }
  const created = crypto.randomUUID()
  localStorage.setItem(nativePushDeviceStorageKey, created)
  return created
}

function useNativePushNotifications(
  session: AccountSession | null,
  navigate: ReturnType<typeof useNavigate>,
) {
  const isNative = Capacitor.isNativePlatform()
  const [status, setStatus] = useState<'unavailable' | 'disabled' | 'requesting' | 'enabled' | 'denied'>(
    isNative ? 'disabled' : 'unavailable',
  )
  const [error, setError] = useState('')
  const listenerSetup = useRef<Promise<void> | null>(null)

  useEffect(() => {
    if (!isNative || !session || session.user.role === 'admin') {
      listenerSetup.current = null
      return
    }
    let active = true
    const owner = session.user.role !== 'customer'
    const endpoint = owner ? '/api/owner/notifications' : '/api/me/notifications'
    const fetcher = owner ? ownerApiFetch : authenticatedApiFetch
    const handles: PluginListenerHandle[] = []
    setStatus('disabled')
    setError('')
    const setup = Promise.all([
      PushNotifications.addListener('registration', ({ value }) => {
        if (!active) return
        void (async () => {
          try {
            const pushEndpoint = owner ? '/api/owner/push-devices' : '/api/me/push-devices'
            const response = await authenticatedApiFetch(pushEndpoint, session.token, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                platform: Capacitor.getPlatform(),
                token: value,
                deviceInstanceId: getNativePushDeviceInstanceId(),
              }),
            })
            const result = await response.json() as { error?: string }
            if (!response.ok) throw new Error(result.error || 'Could not register this device for push notifications.')
            if (active) {
              setStatus('enabled')
              setError('')
            }
          } catch (requestError) {
            if (active) {
              setStatus('disabled')
              setError(requestError instanceof Error
                ? requestError.message
                : 'Could not register this device for push notifications.')
            }
          }
        })()
      }),
      PushNotifications.addListener('registrationError', () => {
        if (active) {
          setStatus('disabled')
          setError('Native push registration failed. Check the platform push configuration and try again.')
        }
      }),
      PushNotifications.addListener('pushNotificationReceived', () => {
        if (active) window.dispatchEvent(new Event('pharma:push-notification'))
      }),
      PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
        if (!active) return
        void (async () => {
          const fallback = owner ? '/dashboard/notifications' : '/notifications'
          const notificationId = Number(notification.data?.notificationId)
          if (!Number.isSafeInteger(notificationId) || notificationId < 1) {
            navigate(fallback)
            return
          }
          try {
            const listResponse = await fetcher(endpoint, session.token)
            const result = await listResponse.json() as { notifications?: OrderNotification[] }
            if (!listResponse.ok || !Array.isArray(result.notifications)) throw new Error('Notification could not be opened.')
            const item = result.notifications.find((entry) => entry.id === notificationId)
            if (!item) {
              navigate(fallback)
              return
            }
            await fetcher(`${endpoint}/${item.id}`, session.token, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ isRead: true }),
            })
            const target = item.referenceType === 'sales_order'
              ? owner ? `/dashboard/orders/${item.referenceId}` : `/orders/${item.referenceId}/progress`
              : item.referenceType === 'medicine_enquiry'
                ? owner ? `/dashboard/medicine-enquiries/${item.referenceId}` : `/medicine-enquiries/${item.referenceId}`
                : !owner && item.referenceType === 'medicine' ? `/product/${item.referenceId}` : fallback
            if (active) navigate(target)
          } catch {
            if (active) navigate(fallback)
          }
        })()
      }),
    ]).then((registered) => {
      if (!active) {
        registered.forEach((handle) => void handle.remove())
        return
      }
      handles.push(...registered)
    }).catch(() => {
      if (active) setError('Native push listeners could not be initialized.')
    })
    listenerSetup.current = setup
    void setup.then(async () => {
      if (!active) return
      const permission = await PushNotifications.checkPermissions()
      if (active && permission.receive === 'granted') {
        setStatus('requesting')
        await PushNotifications.register()
      }
    }).catch(() => {
      if (active) setError('Push permission or registration status could not be checked.')
    })
    return () => {
      active = false
      void setup.finally(() => handles.forEach((handle) => void handle.remove()))
      listenerSetup.current = null
    }
  }, [isNative, navigate, session])

  const enablePush = useCallback(async () => {
    if (!isNative || !session || session.user.role === 'admin') return
    setStatus('requesting')
    setError('')
    try {
      await listenerSetup.current
      const current = await PushNotifications.checkPermissions()
      const permission = current.receive === 'granted' ? current : await PushNotifications.requestPermissions()
      if (permission.receive !== 'granted') {
        setStatus('denied')
        setError('Notification permission was not granted. Change it in your device settings to enable push.')
        return
      }
      await PushNotifications.register()
    } catch (requestError) {
      setStatus('disabled')
      setError(requestError instanceof Error
        ? requestError.message
        : 'Could not enable push notifications.')
    }
  }, [isNative, session])

  return { isNative, status, error, enablePush }
}

const emptyMedicineForm = (): MedicineForm => ({
  catalogueProductId: null,
  name: '',
  brandName: '',
  category: '',
  pack: '',
  strength: '',
  dosageForm: '',
  packQuantity: '',
  packUnit: '',
  price: '',
  stock: '',
  reorderLevel: '10',
  expiry: '',
  sku: '',
  genericName: '',
  composition: '',
  manufacturer: '',
  barcode: '',
  mrp: '',
  purchasePrice: '',
  manufacturingDate: '',
  batchNumber: '',
  gstRate: '0',
  hsnCode: '',
  prescriptionRequired: false,
  description: '',
  imageUrl: '',
})

const medicineFormFromInventory = (item: InventoryRecord): MedicineForm => ({
  catalogueProductId: item.catalogueProductId ?? null,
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
  composition: item.composition ?? '',
  manufacturer: item.manufacturer ?? '',
  barcode: item.barcode ?? '',
  mrp: item.mrp === null || item.mrp === undefined ? '' : String(item.mrp),
  purchasePrice: '',
  manufacturingDate: '',
  batchNumber: item.batchNumber ?? '',
  gstRate: String(item.gstRate),
  hsnCode: item.hsnCode ?? '',
  prescriptionRequired: item.prescriptionRequired,
  description: item.description ?? '',
  imageUrl: item.imageUrl ?? '',
})

type CatalogueProductOption = {
  id: number
  name: string
  brandName: string | null
  genericName: string
  composition: string
  strength: string
  manufacturer: string
  barcode: string | null
  referenceImageUrl: string | null
  packQuantity: number
  packUnit: string
  prescriptionRequired: boolean
  categoryId: number
  category: string
  dosageFormId: number
  dosageForm: string
}

function MedicineBarcodeEntry({
  token,
  onManual,
}: {
  token: string
  onManual: (barcode?: string, identity?: MedicineIdentityPrefill, catalogueProductId?: number | null) => void
}) {
  const [mode, setMode] = useState<'scan' | 'manual'>('scan')
  const [barcodeInput, setBarcodeInput] = useState('')
  const [scanning, setScanning] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [requestOpen, setRequestOpen] = useState(false)
  const [requestSaving, setRequestSaving] = useState(false)
  const [requestMessage, setRequestMessage] = useState('')
  const [requestForm, setRequestForm] = useState({
    name: '',
    brandName: '',
    genericName: '',
    composition: '',
    strength: '',
    dosageForm: '',
    manufacturer: '',
    packDescription: '',
    note: '',
  })

  const submitRequest = async () => {
    if (!requestForm.name.trim() || !requestForm.genericName.trim()) {
      setRequestMessage('Product name and generic name are required.')
      return
    }
    setRequestSaving(true)
    setRequestMessage('')
    try {
      const response = await ownerApiFetch('/api/owner/medicine-catalogue-requests', token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestForm),
      })
      const result = await response.json() as { error?: string; id?: number }
      if (!response.ok) throw new Error(result.error || 'Could not submit the missing-product request.')
      setRequestMessage(`Request #${result.id} submitted to Super Admin review.`)
      setRequestForm({ name: '', brandName: '', genericName: '', composition: '', strength: '', dosageForm: '', manufacturer: '', packDescription: '', note: '' })
      setRequestOpen(false)
    } catch (reason) {
      setRequestMessage(reason instanceof Error ? reason.message : 'Could not submit the missing-product request.')
    } finally {
      setRequestSaving(false)
    }
  }

  const prefillFromCode = async (rawValue: string) => {
    const scanned = parseMedicineBarcodePayload(rawValue)
    let catalogueProduct: CatalogueProductOption | undefined
    let lookupError = ''
    if (scanned.barcode) {
      try {
        const lookupCodes = [scanned.barcode]
        if (/^0\d{12,13}$/.test(scanned.barcode)) lookupCodes.push(scanned.barcode.slice(1))
        for (const code of lookupCodes) {
          const params = new URLSearchParams({ q: code, page: '1', pageSize: '100' })
          const response = await ownerApiFetch(`/api/owner/medicine-catalogue/search?${params}`, token)
          const result = await response.json() as { items?: CatalogueProductOption[]; error?: string }
          if (!response.ok) throw new Error(result.error || 'Could not search the approved medicine catalogue.')
          catalogueProduct = result.items?.find((item) =>
            item.barcode?.trim().toLowerCase() === code.toLowerCase())
          if (catalogueProduct) break
        }
      } catch (reason) {
        lookupError = reason instanceof Error
          ? `Barcode read, but catalogue lookup failed: ${reason.message}. The code is filled in; complete the remaining details manually.`
          : 'Barcode read, but catalogue lookup failed. The code is filled in; complete the remaining details manually.'
      }
    }

    const identity = catalogueProduct
      ? { ...scanned.identity, ...medicineIdentityFromCatalogue(catalogueProduct) }
      : scanned.identity
    onManual(scanned.barcode, identity, catalogueProduct?.id ?? null)
    setMode('manual')
    if (lookupError) {
      setError(lookupError)
      setStatus('')
    } else if (catalogueProduct) {
      setError('')
      setStatus(`Found ${catalogueProduct.name} in the approved catalogue. Review the prefilled details and complete anything missing.`)
    } else if (scanned.barcode) {
      setError('')
      setStatus('Code read. No approved catalogue match was found, so only available QR details and the barcode were filled in.')
    } else if (Object.values(scanned.identity).some(Boolean)) {
      setError('')
      setStatus('QR details were read. Review the prefilled fields and complete anything missing.')
    } else {
      setError('')
      setStatus('The code was read, but it contained no recognized medicine details. You can complete the form manually.')
    }
  }

  const handleImageSelection = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    setError('')
    setStatus('')
    if (!file.type.startsWith('image/')) {
      setError('Choose an image containing a barcode or QR code.')
      return
    }
    if (file.size > 12 * 1024 * 1024) {
      setError('Choose an image smaller than 12 MB.')
      return
    }
    setScanning(true)
    let imageUrl = ''
    try {
      const { BrowserMultiFormatReader } = await import('@zxing/browser')
      imageUrl = URL.createObjectURL(file)
      const result = await new BrowserMultiFormatReader().decodeFromImageUrl(imageUrl)
      await prefillFromCode(result.getText())
    } catch (reason) {
      const detail = reason instanceof Error ? ` ${reason.message}` : ''
      setError(`No readable barcode or QR code was found.${detail} Try a clear, well-lit photo, or enter the code manually.`)
    } finally {
      if (imageUrl) URL.revokeObjectURL(imageUrl)
      setScanning(false)
    }
  }

  const handleCodeSubmit = async () => {
    const value = barcodeInput.trim()
    if (!value) return
    setScanning(true)
    setError('')
    setStatus('')
    try {
      await prefillFromCode(value)
    } catch (reason) {
      setError(reason instanceof Error
        ? `Could not process that code: ${reason.message}`
        : 'Could not process that code. Check it and try again, or continue manually.')
    } finally {
      setScanning(false)
    }
  }

  return (
    <section className="medicine-catalogue-picker medicine-barcode-entry" aria-label="Medicine barcode or QR entry">
      <div>
        <strong>Medicine entry</strong>
        <p>Scan a barcode or QR image to prefill details, or choose an approved product from the catalogue. You can also enter a medicine manually; manual products remain pharmacy-only.</p>
      </div>
      <div className="medicine-entry-tabs" role="tablist" aria-label="Medicine entry method">
        <button type="button" role="tab" aria-selected={mode === 'scan'} className={mode === 'scan' ? 'active' : ''} onClick={() => setMode('scan')}>
          <QrCode className="icon" aria-hidden="true" /> Scan barcode or QR
        </button>
        <button type="button" role="tab" aria-selected={mode === 'manual'} className={mode === 'manual' ? 'active' : ''} onClick={() => {
          setMode('manual')
          setError('')
          setStatus('')
          onManual()
        }}>Add manually</button>
      </div>
      {mode === 'scan' ? (
        <>
          <label className="medicine-barcode-photo">
            <span><Camera className="icon" aria-hidden="true" /> Take a photo or upload a barcode/QR image</span>
            <input type="file" accept="image/*" capture="environment" disabled={scanning} onChange={(event) => void handleImageSelection(event)} />
          </label>
          <div className="medicine-catalogue-barcode">
            <label>Or enter a barcode or QR text
              <input
                autoComplete="off"
                value={barcodeInput}
                onChange={(event) => setBarcodeInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    void handleCodeSubmit()
                  }
                }}
                maxLength={200}
                placeholder="Type a code or use a handheld scanner"
                disabled={scanning}
              />
            </label>
            <button type="button" className="quiet-action" disabled={!barcodeInput.trim() || scanning} onClick={() => void handleCodeSubmit()}>
              {scanning ? 'Reading…' : 'Use code'}
            </button>
          </div>
          <p className="medicine-barcode-guidance">If a code matches an approved medicine, its identity details will be prefilled. Otherwise, the barcode is added and the remaining fields can be completed manually.</p>
        </>
      ) : (
        <p className="medicine-enquiry-hint">Complete the medicine identity below. New manual products remain pharmacy-only until reviewed and approved.</p>
      )}
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      {status && <p className="medicine-enquiry-hint" role="status">{status}</p>}
      <button type="button" className="quiet-action medicine-catalogue-request-toggle" onClick={() => setRequestOpen((open) => !open)}>
        {requestOpen ? 'Close missing-product request' : 'Request a missing product'}
      </button>
      {requestMessage && <p className="medicine-enquiry-hint" role={requestMessage.startsWith('Request #') ? 'status' : 'alert'}>{requestMessage}</p>}
      {requestOpen && (
        <div className="medicine-catalogue-request-form">
          <label>Product name<input required maxLength={200} value={requestForm.name} onChange={(event) => setRequestForm((current) => ({ ...current, name: event.target.value }))} /></label>
          <label>Generic name<input required maxLength={200} value={requestForm.genericName} onChange={(event) => setRequestForm((current) => ({ ...current, genericName: event.target.value }))} /></label>
          <label>Brand<input maxLength={200} value={requestForm.brandName} onChange={(event) => setRequestForm((current) => ({ ...current, brandName: event.target.value }))} /></label>
          <label>Composition<input maxLength={500} value={requestForm.composition} onChange={(event) => setRequestForm((current) => ({ ...current, composition: event.target.value }))} /></label>
          <label>Strength<input maxLength={100} value={requestForm.strength} onChange={(event) => setRequestForm((current) => ({ ...current, strength: event.target.value }))} /></label>
          <label>Dosage form<input maxLength={100} value={requestForm.dosageForm} onChange={(event) => setRequestForm((current) => ({ ...current, dosageForm: event.target.value }))} /></label>
          <label>Manufacturer<input maxLength={200} value={requestForm.manufacturer} onChange={(event) => setRequestForm((current) => ({ ...current, manufacturer: event.target.value }))} /></label>
          <label>Pack description<input maxLength={200} value={requestForm.packDescription} onChange={(event) => setRequestForm((current) => ({ ...current, packDescription: event.target.value }))} /></label>
          <label className="medicine-catalogue-request-wide">Note<textarea maxLength={1000} value={requestForm.note} onChange={(event) => setRequestForm((current) => ({ ...current, note: event.target.value }))} /></label>
          <button type="button" className="accept-action" disabled={requestSaving} onClick={() => void submitRequest()}>{requestSaving ? 'Submitting…' : 'Submit request'}</button>
        </div>
      )}
    </section>
  )
}

function MedicineCataloguePicker({
  token,
  onSelect,
}: {
  token: string
  onSelect: (product: CatalogueProductOption) => void
}) {
  const [categories, setCategories] = useState<CatalogueTaxonomyItem[]>([])
  const [dosageForms, setDosageForms] = useState<CatalogueTaxonomyItem[]>([])
  const [categoryRootId, setCategoryRootId] = useState('')
  const [categoryLeafId, setCategoryLeafId] = useState('')
  const [formRootId, setFormRootId] = useState('')
  const [formLeafId, setFormLeafId] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [retry, setRetry] = useState(0)
  const [results, setResults] = useState<CatalogueProductOption[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const categoryRoots = categories.filter((item) => item.parentId === null)
  const categoryChildren = categories.filter((item) => item.parentId === Number(categoryRootId))
  const formRoots = dosageForms.filter((item) => item.parentId === null)
  const formChildren = dosageForms.filter((item) => item.parentId === Number(formRootId))
  const activeCategoryId = categoryLeafId || (
    categoryRootId && categoryChildren.length === 0 ? categoryRootId : ''
  )
  const activeDosageFormId = formLeafId || (
    formRootId && formChildren.length === 0 ? formRootId : ''
  )
  const hasSearchCriteria = Boolean(query.trim() || activeCategoryId || activeDosageFormId)

  useEffect(() => {
    let cancelled = false
    void ownerApiFetch('/api/owner/medicine-catalogue/categories', token)
      .then(async (response) => {
        const result = await response.json() as { categories?: CatalogueTaxonomyItem[]; dosageForms?: CatalogueTaxonomyItem[]; error?: string }
        if (!response.ok) throw new Error(result.error || 'Could not load catalogue filters.')
        if (!cancelled) {
          setCategories(result.categories ?? [])
          setDosageForms(result.dosageForms ?? [])
        }
      })
      .catch((reason) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : 'Could not load catalogue filters.')
      })
    return () => { cancelled = true }
  }, [token])

  useEffect(() => {
    const categoryId = activeCategoryId
    const dosageFormId = activeDosageFormId
    if (!hasSearchCriteria) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      setLoading(true)
      const params = new URLSearchParams({ page: String(page), pageSize: '20' })
      if (query.trim()) params.set('q', query.trim())
      if (categoryId) params.set('categoryId', categoryId)
      if (dosageFormId) params.set('dosageFormId', dosageFormId)
      void ownerApiFetch(`/api/owner/medicine-catalogue/search?${params}`, token)
        .then(async (response) => {
          const result = await response.json() as { items?: CatalogueProductOption[]; total?: number; error?: string }
          if (!response.ok) throw new Error(result.error || 'Could not search the approved catalogue.')
          if (!cancelled) {
            setResults(result.items ?? [])
            setTotal(result.total ?? 0)
            setError('')
          }
        })
        .catch((reason) => {
          if (!cancelled) setError(reason instanceof Error ? reason.message : 'Could not search the approved catalogue.')
        })
        .finally(() => {
          if (!cancelled) setLoading(false)
        })
    }, 250)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [activeCategoryId, activeDosageFormId, hasSearchCriteria, page, query, retry, token])

  const pages = Math.max(1, Math.ceil(total / 20))

  return (
    <section className="medicine-catalogue-picker" aria-label="Approved medicine catalogue">
      <div>
        <strong>Approved catalogue</strong>
        <p>Select the exact approved product variant. Pricing, batch, and stock details remain pharmacy-specific below.</p>
      </div>
      <label>Product category
            <select value={categoryRootId} onChange={(event) => { setCategoryRootId(event.target.value); setCategoryLeafId(''); setPage(1) }}>
              <option value="">All categories</option>
              {categoryRoots.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
      </label>
      {categoryChildren.length > 0 && <label>Category
            <select value={categoryLeafId} onChange={(event) => { setCategoryLeafId(event.target.value); setPage(1) }}>
              <option value="">Choose category</option>
              {categoryChildren.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
      </label>}
      <label>Dosage family
            <select value={formRootId} onChange={(event) => { setFormRootId(event.target.value); setFormLeafId(''); setPage(1) }}>
              <option value="">All dosage forms</option>
              {formRoots.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
      </label>
      {formChildren.length > 0 && <label>Dosage form
            <select value={formLeafId} onChange={(event) => { setFormLeafId(event.target.value); setPage(1) }}>
              <option value="">Choose dosage form</option>
              {formChildren.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
      </label>}
      <label className="medicine-catalogue-search">Search name, brand, generic, composition, strength, manufacturer, or barcode
            <input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1) }} maxLength={200} placeholder="Search approved medicine variants" />
      </label>
      {error && <div className="owner-form-error" role="alert">{error}<button type="button" className="quiet-action" onClick={() => setRetry((current) => current + 1)}>Retry</button></div>}
      {loading && <p className="medicine-enquiry-hint" role="status">Searching approved catalogue…</p>}
      {!loading && results.length > 0 && (
            <div className="medicine-catalogue-results" role="list" aria-label={`${total} approved catalogue products`}>
              {results.map((item) => (
                <button type="button" role="listitem" key={item.id} onClick={() => onSelect(item)}>
                  <span className="medicine-catalogue-thumb">
                    {item.referenceImageUrl
                      ? <img src={item.referenceImageUrl} alt="" loading="lazy" />
                      : <Pill className="icon" aria-hidden="true" />}
                  </span>
                  <span><strong>{item.name}</strong>
                    <span>{[item.brandName, item.genericName, item.strength, item.dosageForm].filter(Boolean).join(' · ')}</span>
                    <small>{item.composition} · {item.manufacturer} · {item.packQuantity} {item.packUnit}{item.barcode ? ` · Barcode ${item.barcode}` : ''}</small>
                  </span>
                </button>
              ))}
            </div>
      )}
      {!loading && hasSearchCriteria && results.length === 0 && !error && (
            <p className="medicine-enquiry-hint">No approved variants match these filters. Use barcode entry or add the product manually.</p>
      )}
      {!loading && total > 20 && (
            <nav className="medicine-catalogue-pagination" aria-label="Catalogue results pages">
              <button type="button" className="quiet-action" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Previous</button>
              <span>Page {page} of {pages}</span>
              <button type="button" className="quiet-action" disabled={page >= pages} onClick={() => setPage((current) => current + 1)}>Next</button>
            </nav>
      )}
    </section>
  )
}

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

const categoryIconByName: Record<string, string> = {
  'allergy care': '🌼',
  antibiotics: '🧫',
  'baby care': '🍼',
  'blood pressure': '📈',
  capsules: '💊',
  'cardiac care': '❤️',
  'cold and cough': '🤧',
  'diabetes care': '🩸',
  'digestive health': '🍽️',
  'ear care': '👂',
  'eye care': '👁️',
  'fever and inflammation': '🌡️',
  'first aid': '🩹',
  'healthcare products': '🛍️',
  'medical devices': '🩺',
  medicines: '⚕️',
  ors: '🧃',
  other: '📦',
  'other medicines': '🧪',
  'pain relief': '🤕',
  'personal care': '🧼',
  'respiratory care': '🫁',
  'skin care': '🧴',
  sprays: '💨',
  'surgical products': '🏥',
  syringes: '💉',
  syrups: '🥤',
  tablets: '🔵',
  vitamins: '🌿',
  'vitamins and supplements': '🥬',
  "women's health": '🌸',
}

const ownerMedicineCategoryOptions = [
  'Tablets', 'Capsules', 'Syrups', 'ORS', 'Sprays', 'Vitamins',
  'Pain relief', 'Fever and inflammation', 'Cold and cough', 'Antibiotics',
  'Diabetes care', 'Cardiac care', 'Blood pressure', 'Respiratory care',
  'Allergy care', 'Digestive health', 'Vitamins and supplements', 'Skin care',
  'Eye care', 'Ear care', "Women's health", 'Other medicines', 'First Aid',
  'Medical Devices', 'Syringes', 'Personal care', 'Baby care',
  'Surgical Products', 'Other',
]
const ownerMedicineDosageOptions = [
  'Tablet', 'Capsule', 'Syrup', 'Suspension', 'Injection', 'Cream', 'Ointment',
  'Gel', 'Eye drops', 'Ear drops', 'Nasal drops and sprays', 'Inhaler', 'Powder',
  'Sachets', 'Solution', 'Suppositories', 'Patches', 'Medical devices',
  'Surgical products', 'Other',
]

function medicineCodeRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function medicineCodeField(record: Record<string, unknown>, ...aliases: string[]) {
  const keys = new Set(aliases.map((alias) => alias.toLowerCase().replace(/[^a-z]/g, '')))
  const value = Object.entries(record).find(([key, item]) =>
    keys.has(key.toLowerCase().replace(/[^a-z]/g, '')) &&
    (typeof item === 'string' || typeof item === 'number'))?.[1]
  return value === undefined ? '' : String(value).trim().slice(0, 500)
}

function extractMedicineBarcode(value: string) {
  const text = value.trim().slice(0, 2000)
  const gs1Text = text.startsWith(']C1') ? text.slice(3) : text
  const gs1ElementString = gs1Text.match(/^01(\d{14})/)
  if (gs1ElementString) {
    const remaining = gs1Text.slice(16)
    if (!remaining || /^(?:10|11|13|15|17|20|21|30|37)/.test(remaining) ||
        remaining.charCodeAt(0) === 29) return gs1ElementString[1]
  }

  try {
    const url = new URL(text)
    const segments = url.pathname.split('/').filter(Boolean)
    const gtinIndex = segments.indexOf('01')
    const pathGtin = gtinIndex >= 0 ? segments[gtinIndex + 1] : ''
    if (pathGtin && /^\d{14}$/.test(pathGtin)) return pathGtin
    for (const key of ['gtin', 'barcode', 'ean', 'upc']) {
      const queryCode = url.searchParams.get(key)
      if (queryCode && /^[A-Za-z0-9][A-Za-z0-9._/-]{0,99}$/.test(queryCode)) return queryCode
    }
  } catch {
    // Non-URL barcode values are handled below.
  }

  if (/^\d{8,14}$/.test(text)) return text
  return /^[A-Za-z0-9][A-Za-z0-9._/-]{0,99}$/.test(text) ? text : ''
}

function parseMedicineBarcodePayload(rawValue: string) {
  const text = rawValue.trim().slice(0, 2000)
  let payload: unknown
  try {
    payload = JSON.parse(text)
  } catch {
    payload = null
  }
  const record = medicineCodeRecord(payload)
    ? medicineCodeRecord(payload.product) ? payload.product
      : medicineCodeRecord(payload.medicine) ? payload.medicine
        : payload
    : null
  let identity: MedicineIdentityPrefill = {}
  let barcodeCandidate = ''

  if (record) {
    barcodeCandidate = medicineCodeField(record, 'barcode', 'gtin', 'ean', 'upc', 'productCode')
    const quantity = medicineCodeField(record, 'packQuantity', 'quantity', 'unitsPerPack')
    const packDescription = medicineCodeField(record, 'pack', 'packSize', 'packDescription')
    const parsedPack = (packDescription || quantity).match(/^\s*(\d{1,6})\s+(.+?)\s*$/)
    const quantityValue = /^\d{1,6}$/.test(quantity)
      ? quantity
      : parsedPack?.[1] ?? ''
    const categoryText = medicineCodeField(record, 'category')
    const dosageFormText = medicineCodeField(record, 'dosageForm', 'form')
    identity = {
      name: medicineCodeField(record, 'name', 'medicineName', 'productName').slice(0, 200),
      brandName: medicineCodeField(record, 'brandName', 'brand').slice(0, 200),
      genericName: medicineCodeField(record, 'genericName', 'generic', 'activeIngredient').slice(0, 200),
      composition: medicineCodeField(record, 'composition', 'ingredients'),
      strength: medicineCodeField(record, 'strength').slice(0, 100),
      dosageForm: ownerMedicineDosageOptions.find((option) =>
        option.toLowerCase() === dosageFormText.toLowerCase()) ?? '',
      packQuantity: quantityValue,
      packUnit: (medicineCodeField(record, 'packUnit', 'unit') || parsedPack?.[2] || '').slice(0, 50),
      category: ownerMedicineCategoryOptions.find((option) =>
        option.toLowerCase() === categoryText.toLowerCase()) ?? '',
      manufacturer: medicineCodeField(record, 'manufacturer', 'manufacturerName').slice(0, 200),
    }
  } else if (!/^https?:\/\//i.test(text) && !extractMedicineBarcode(text) &&
      /[a-z]/i.test(text) && !Array.from(text).some((character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)) {
    identity = { name: text.slice(0, 200) }
  }

  return {
    barcode: extractMedicineBarcode(barcodeCandidate) || extractMedicineBarcode(text),
    identity,
  }
}

function medicineIdentityFromCatalogue(product: CatalogueProductOption): MedicineIdentityPrefill {
  return {
    name: product.name,
    brandName: product.brandName ?? product.name,
    genericName: product.genericName,
    composition: product.composition,
    strength: product.strength,
    dosageForm: product.dosageForm,
    packQuantity: String(product.packQuantity),
    packUnit: product.packUnit,
    category: product.category,
    manufacturer: product.manufacturer,
    prescriptionRequired: product.prescriptionRequired,
  }
}

type CatalogueTaxonomyItem = { id: number; name: string; parentId: number | null }

type OwnerMoreEntry = {
  label: string
  description: string
  icon: LucideIcon
  links: Array<{ label: string; section: string }>
}

const sidebarItems: OwnerNavigationItem[] = [
  { label: 'Home', section: 'home', icon: LayoutGrid, group: 'primary' },
  { label: 'Orders', section: 'orders', icon: ClipboardList, group: 'primary' },
  { label: 'Inventory', section: 'medicines', icon: Pill, group: 'primary' },
  { label: 'POS', section: 'pos', icon: ShoppingBag, group: 'primary' },
  { label: 'Business settings', section: 'settings', icon: Settings, group: 'business' },
  { label: 'Subscription', section: 'subscription', icon: CreditCard, group: 'business' },
  { label: 'Finance & sales', section: 'finance', icon: ClipboardList, group: 'business' },
  { label: 'Discount campaigns', section: 'discounts', icon: ClipboardList, group: 'business' },
  { label: 'Prescriptions', section: 'prescriptions', icon: ClipboardList, group: 'clinical' },
  { label: 'Medicine enquiries', section: 'medicine-enquiries', icon: MessageCircle, group: 'clinical' },
  { label: 'Notifications', section: 'notifications', icon: BellRing, group: 'clinical' },
  { label: 'Suppliers', section: 'suppliers', icon: Users, group: 'business' },
  { label: 'Purchases', section: 'purchases', icon: PackageCheck, group: 'business' },
  { label: 'Delivery', section: 'delivery', icon: Truck, group: 'business' },
  { label: 'Verification', section: 'verification', icon: BadgeAlert, group: 'clinical' },
  { label: 'Application status', section: 'application-status', icon: ClipboardList, group: 'clinical' },
  { label: 'Stock alerts', section: 'alerts', icon: BadgeAlert, group: 'clinical' },
  { label: 'Staff', section: 'staff', icon: Users, group: 'clinical' },
]

const customerTabs = ['Home', 'Explore', 'Orders', 'Enquiries', 'Account']

function App() {
  const isDevelopmentPreview = import.meta.env.DEV && /^\/__preview\/(?:o(?:20|21|27|28|29|33)|a0[1-5])\/?$/.test(window.location.pathname)
  if (isDevelopmentPreview) {
    return (
      <BrowserRouter>
        <Routes>
          <Route path="/__preview/:screen" element={<DevelopmentScreenPreview />} />
          <Route path="*" element={<Navigate to="/__preview/o20" replace />} />
        </Routes>
      </BrowserRouter>
    )
  }
  return <Application />
}

function Application() {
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
        icon: categoryIconByName[name.trim().toLowerCase()] ?? '📦',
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
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])
  const [accountSession, setAccountSession] = useState<AccountSession | null>(null)
  const [customerAddressCheck, setCustomerAddressCheck] = useState<{
    userId: number
    status: 'missing' | 'present' | 'error'
    message?: string
  } | null>(null)
  const [addressPromptDeferredFor, setAddressPromptDeferredFor] = useState<number | null>(null)
  const [addressCheckRetry, setAddressCheckRetry] = useState(0)
  const [authReady, setAuthReady] = useState(false)
  const [authError, setAuthError] = useState('')
  const [favoriteIds, setFavoriteIds] = useState<number[]>([])
  const [favoritesLoading, setFavoritesLoading] = useState(true)
  const [favoritesError, setFavoritesError] = useState('')
  const favoritesRequestId = useRef(0)
  const [customerSettings, setCustomerSettings] = useState<CustomerSettings>(defaultCustomerSettings)
  const [customerSettingsError, setCustomerSettingsError] = useState('')
  const nativePush = useNativePushNotifications(accountSession, navigate)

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

    const userId = accountSession.user.id
    const loadCustomerAddressStatus = async () => {
      try {
        const response = await authenticatedApiFetch('/api/me/addresses', accountSession.token)
        const result: unknown = await response.json()
        if (!response.ok) {
          const error = typeof result === 'object' && result !== null && 'error' in result &&
            typeof result.error === 'string'
            ? result.error
            : 'Could not check your saved delivery address.'
          throw new Error(error)
        }
        if (typeof result !== 'object' || result === null || !('addresses' in result) || !Array.isArray(result.addresses)) {
          throw new Error('The saved-address response was invalid.')
        }
        if (!cancelled) {
          const hasAddress = result.addresses.length > 0
          setCustomerAddressCheck({ userId, status: hasAddress ? 'present' : 'missing' })
          if (hasAddress) {
            setAddressPromptDeferredFor((current) => current === userId ? null : current)
          }
        }
      } catch (requestError) {
        if (!cancelled) {
          setCustomerAddressCheck({
            userId,
            status: 'error',
            message: requestError instanceof Error ? requestError.message : 'Could not check your saved delivery address.',
          })
        }
      }
    }
    void loadCustomerAddressStatus()
    return () => { cancelled = true }
  }, [accountSession, addressCheckRetry])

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
    setCustomerAddressCheck(null)
    setAddressPromptDeferredFor(null)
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
        const canRegisterPush = accountSession.user.role === 'customer' ||
          accountSession.user.role === 'pharmacy_owner' ||
          accountSession.user.role === 'pharmacy_staff'
        const response = await authenticatedApiFetch('/api/auth/logout', accountSession.token, {
          method: 'POST',
          ...(nativePush.isNative && canRegisterPush
            ? {
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ deviceInstanceId: getNativePushDeviceInstanceId() }),
              }
            : {}),
        })
        if (!response.ok) throw new Error('The server could not end this session.')
        if (nativePush.isNative && canRegisterPush) await PushNotifications.unregister()
      } catch (requestError) {
        setAuthError(requestError instanceof Error ? requestError.message : 'Could not end this session.')
      }
    }
    localStorage.removeItem(SESSION_STORAGE_KEY)
    localStorage.removeItem(SESSION_EXPIRY_KEY)
    setCustomerSettings(defaultCustomerSettings)
    setCustomerAddressCheck(null)
    setAddressPromptDeferredFor(null)
    setAccountSession(null)
    navigate('/welcome', { replace: true })
  }

  const handlePharmacyNameChange = (name: string) => {
    setAccountSession((current) => current
      ? { ...current, user: { ...current.user, pharmacyName: name } }
      : current)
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
            <Route path="/dashboard/orders/:orderId/:orderView?" element={<DashboardPage ownerSession={accountSession} onCatalogChange={onCatalogChange} onPharmacyNameChange={handlePharmacyNameChange} onSignOut={() => void signOut()} nativePush={nativePush} />} />
            <Route
              path="/dashboard/medicine-enquiries/:enquiryId"
              element={<DashboardPage ownerSession={accountSession} onCatalogChange={onCatalogChange} onPharmacyNameChange={handlePharmacyNameChange} onSignOut={() => void signOut()} nativePush={nativePush} />}
            />
            <Route
              path="/dashboard/:section?"
              element={<DashboardPage ownerSession={accountSession} onCatalogChange={onCatalogChange} onPharmacyNameChange={handlePharmacyNameChange} onSignOut={() => void signOut()} nativePush={nativePush} />}
            />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </div>
      </div>
    )
  }

  const addressPromptOpen = accountSession.user.role === 'customer' &&
    customerAddressCheck?.userId === accountSession.user.id &&
    customerAddressCheck.status === 'missing' &&
    addressPromptDeferredFor !== accountSession.user.id

  return (
    <div className="app-shell">
      <div className="app-frame" inert={addressPromptOpen}>
        {customerSettingsError && <p className="owner-form-error" role="alert">{customerSettingsError}</p>}
        {customerAddressCheck?.userId === accountSession.user.id && customerAddressCheck.status === 'error' && (
          <div className="owner-form-error" role="alert">
            <p>{customerAddressCheck.message} Home delivery may not be available until your address is saved.</p>
            <button type="button" className="quiet-action" onClick={() => setAddressCheckRetry((current) => current + 1)}>
              Check again
            </button>
          </div>
        )}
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
          <Route path="/notifications" element={<OrderNotificationsPage session={accountSession} isOwner={false} nativePush={nativePush} />} />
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
      {addressPromptOpen && (
        <div className="customer-address-onboarding-backdrop">
          <section
            className="customer-address-onboarding-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="customer-address-onboarding-title"
            aria-describedby="customer-address-onboarding-description"
          >
            <span className="customer-address-onboarding-icon"><MapPin className="icon" aria-hidden="true" /></span>
            <h2 id="customer-address-onboarding-title">Add a delivery address</h2>
            <p id="customer-address-onboarding-description">
              Add a delivery address to enable home delivery. Until one is saved, home delivery won’t be available. Choose Afterwards to continue now; we’ll remind you next time you sign in.
            </p>
            <button type="button" autoFocus onClick={() => {
              setAddressPromptDeferredFor(accountSession.user.id)
              navigate('/profile/addresses/add')
            }}>
              OK, add address
            </button>
            <button type="button" className="customer-address-onboarding-later" onClick={() => {
              setAddressPromptDeferredFor(accountSession.user.id)
            }}>
              Afterwards
            </button>
          </section>
        </div>
      )}
      {!addressPromptOpen && <CustomerScrollHeader />}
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
            <Bell className="icon" aria-hidden="true" />
            <span className="c01-notifications-label">Notifications</span>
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
              type="button"
              aria-pressed={selectedCategory === category.name}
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
                  <img src={product.image} alt={product.name} loading="lazy" decoding="async" />
                  <button
                    type="button"
                    className={favoriteIds.includes(product.id) ? 'wish-button selected' : 'wish-button'}
                    aria-label={favoriteIds.includes(product.id) ? `Remove ${product.name} from favorites` : `Add ${product.name} to favorites`}
                    onClick={() => void onToggleFavorite(product.id)}
                  ><Heart className="icon" /></button>
                </div>
                <h4>{product.name}</h4>
                <p className="c01-product-brand">Brand: {product.brandName || 'Not specified'}</p>
                <div className="c01-product-details">
                  <span>{product.packQuantity && product.packUnit
                    ? `Pack: ${product.packQuantity} ${product.packUnit}`
                    : `Pack: ${product.pack || 'Not specified'}`}</span>
                  <span className="c01-product-rating">
                    <span className="c01-rating-stars" aria-hidden="true">
                      {Array.from({ length: 5 }, (_, index) => (
                        <Star
                          key={index}
                          className={product.reviewCount && index < Math.round(product.rating ?? 0) ? 'icon is-rated' : 'icon'}
                        />
                      ))}
                    </span>
                    <span>{(product.rating ?? 0).toFixed(1)} ({product.reviewCount ?? 0})</span>
                  </span>
                </div>
                <div className="c01-product-price">
                  <strong>₹{product.price.toLocaleString('en-IN')}</strong>
                  <span className={product.stock <= 5 ? 'is-low' : ''}>
                    {product.stock > 0 ? `${product.stock} left` : 'Unavailable'}
                  </span>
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
          {!currentPharmacy.deliveryAvailable || currentPharmacy.deliveryFee === null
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
            aria-label="Search by name, brand, ingredient or strength"
            placeholder="Search by name, brand, ingredient or strength"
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
              <p className="c03-product-meta">{[
                product.brandName && product.brandName.toLowerCase() !== product.name.toLowerCase() ? product.brandName : null,
                product.genericName && product.genericName.toLowerCase() !== product.name.toLowerCase() ? product.genericName : null,
                product.pack || product.category,
              ].filter(Boolean).join(' · ')}</p>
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
  const navIcons = [Home, Search, ClipboardList, MessageCircle, User]
  const navPaths = ['/', '/catalog', '/orders', '/medicine-enquiries', '/profile']

  return createPortal(
    <nav className="bottom-nav" aria-label="Customer navigation">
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

function customerPageTitle(pathname: string) {
  const exactTitles: Record<string, string> = {
    '/': 'Home',
    '/pharmacies': 'Find a pharmacy',
    '/catalog': 'Explore medicines',
    '/catalog/filters': 'Filter & sort',
    '/favorites': 'Your favorites',
    '/cart': 'Your cart',
    '/medicine-enquiries': 'Medicine enquiries',
    '/medicine-enquiries/new': 'New enquiry',
    '/orders': 'My orders',
    '/orders/history': 'Order history',
    '/notifications': 'Notifications',
    '/profile': 'My account',
    '/profile/addresses/add': 'Add delivery address',
    '/checkout': 'Checkout',
  }
  if (exactTitles[pathname]) return exactTitles[pathname]
  if (/^\/pharmacies\/[^/]+$/.test(pathname)) return 'Pharmacy details'
  if (/^\/medicine-enquiries\/[^/]+$/.test(pathname)) return 'Enquiry details'
  if (/^\/product\/[^/]+\/reviews$/.test(pathname)) return 'Product reviews'
  if (/^\/product\/[^/]+$/.test(pathname)) return 'Product details'
  if (/^\/compare\/[^/]+$/.test(pathname)) return 'Compare medicines'
  if (/^\/orders\/[^/]+\/confirmation$/.test(pathname)) return 'Order confirmation'
  if (/^\/orders\/[^/]+\/delivery-code$/.test(pathname)) return 'Delivery code'
  if (/^\/orders\/[^/]+\/return$/.test(pathname)) return 'Return request'
  if (/^\/orders\/[^/]+\/progress$/.test(pathname)) return 'Order tracking'
  if (/^\/orders\/[^/]+$/.test(pathname)) return 'Order details'
  if (/^\/prescription-required\/[^/]+$/.test(pathname)) return 'Prescription required'
  if (pathname.startsWith('/profile/')) {
    const section = pathname.split('/')[2]
    const sectionTitles: Record<string, string> = {
      edit: 'Edit profile',
      addresses: 'Saved addresses',
      family: 'Family profiles',
      reminders: 'Reminders and stock alerts',
      preferences: 'Profile & preferences',
      communications: 'Pharmacy communication',
    }
    return sectionTitles[section] || 'Account settings'
  }
  return 'Pharma Plus'
}

function ScrollPageHeader({
  title,
  onBack,
  backDisabled = false,
  centerInWorkspace = false,
}: {
  title: string
  onBack: () => void
  backDisabled?: boolean
  centerInWorkspace?: boolean
}) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    let revealTimer: number | undefined
    const handleScroll = () => {
      window.clearTimeout(revealTimer)
      setVisible(false)
      if (window.scrollY < 90) return
      revealTimer = window.setTimeout(() => setVisible(true), 220)
    }

    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', handleScroll)
      window.clearTimeout(revealTimer)
    }
  }, [])

  return createPortal(
    <nav
      className={`scroll-page-header${visible ? ' visible' : ''}${centerInWorkspace ? ' workspace-centered' : ''}`}
      aria-label={`${title} navigation`}
      aria-hidden={!visible}
      inert={!visible}
    >
      <button
        className="scroll-page-header-back"
        type="button"
        aria-label="Go back"
        onClick={onBack}
        disabled={backDisabled}
      >
        <ArrowLeft className="icon" aria-hidden="true" />
      </button>
      <span className="scroll-page-header-title">{title}</span>
      <span className="scroll-page-header-brand" aria-hidden="true">P+</span>
    </nav>,
    document.body,
  )
}

function CustomerScrollHeader() {
  const navigate = useNavigate()
  const location = useLocation()
  const title = customerPageTitle(location.pathname)

  const goBack = () => {
    const historyState = window.history.state
    if (
      historyState && typeof historyState === 'object' &&
      'idx' in historyState && typeof historyState.idx === 'number' && historyState.idx > 0
    ) {
      navigate(-1)
      return
    }
    navigate('/')
  }

  return <ScrollPageHeader key={location.pathname} title={title} onBack={goBack} />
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
        <div className="c22-new-enquiry-heading">
          <p className="eyebrow">CUSTOMER</p>
          <div className="c22-new-enquiry-title-row">
            <BackButton fallback="/medicine-enquiries" />
            <h1>{text('enquiry.start')}</h1>
          </div>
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
  const cameraInput = useRef<HTMLInputElement>(null)
  const galleryInput = useRef<HTMLInputElement>(null)
  const { id } = useParams()
  const enquiryId = Number(id)
  const [enquiry, setEnquiry] = useState<MedicineEnquiry | null>(null)
  const [reply, setReply] = useState('')
  const [selectedImage, setSelectedImage] = useState<{ file: File; preview: string } | null>(null)
  const [uploadCapability, setUploadCapability] = useState<{
    scannerEnabled: boolean
    encryptionConfigured: boolean
    medicineEnquiryImageUploadAvailable: boolean
  } | null>(null)
  const [capabilityError, setCapabilityError] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const text = (key: Parameters<typeof customerText>[1]) => customerText(locale, key)
  const selectImage = (file: File | undefined) => {
    if (!file) return
    if (file.size > 5 * 1024 * 1024) {
      setError('Enquiry images must be 5 MB or smaller.')
      setSelectedImage(null)
      if (cameraInput.current) cameraInput.current.value = ''
      if (galleryInput.current) galleryInput.current.value = ''
      return
    }
    setError('')
    setSelectedImage({ file, preview: URL.createObjectURL(file) })
  }

  const selectedImagePreview = selectedImage?.preview
  useEffect(() => () => {
    if (selectedImagePreview) URL.revokeObjectURL(selectedImagePreview)
  }, [selectedImagePreview])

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
      form.set('message', reply.trim())
      if (selectedImage) form.set('file', selectedImage.file)
      const response = await authenticatedApiFetch(`/api/me/medicine-enquiries/${enquiry.id}/messages`, session.token, {
        method: 'POST',
        body: form,
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not send your reply.')
      setReply('')
      setSelectedImage(null)
      if (cameraInput.current) cameraInput.current.value = ''
      if (galleryInput.current) galleryInput.current.value = ''
      await loadThread()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not send your reply.')
    } finally {
      setBusy(false)
    }
  }

  const firstCustomerMessage = enquiry?.messages.find((message) => message.senderRole === 'customer')
  const canAttachImage = uploadCapability?.medicineEnquiryImageUploadAvailable === true
  const attachmentUnavailableMessage = capabilityError
    ? `${text('enquiry.imageUnavailable')}: ${capabilityError}`
    : !uploadCapability
      ? text('enquiry.checkingImageAvailability')
      : !uploadCapability.scannerEnabled
        ? text('enquiry.imageUnavailableScanner')
        : !uploadCapability.encryptionConfigured
          ? text('enquiry.imageUnavailableEncryption')
          : text('enquiry.imageUnavailableStorage')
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
              scrollToLatest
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
            {selectedImage && (
              <div className="c23-selected-attachment">
                <img src={selectedImage.preview} alt={text('enquiry.imagePreview')} />
                <span>{selectedImage.file.name}</span>
                <button
                  type="button"
                  aria-label="Remove selected image"
                  onClick={() => {
                    setSelectedImage(null)
                    if (cameraInput.current) cameraInput.current.value = ''
                    if (galleryInput.current) galleryInput.current.value = ''
                  }}
                >
                  <X className="icon" aria-hidden="true" />
                </button>
              </div>
            )}
            <input
              ref={cameraInput}
              className="medicine-enquiry-file-input"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              aria-label={text('enquiry.camera')}
              disabled={!canAttachImage || busy}
              onChange={(event) => selectImage(event.target.files?.[0])}
            />
            <input
              ref={galleryInput}
              className="medicine-enquiry-file-input"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-label={text('enquiry.gallery')}
              disabled={!canAttachImage || busy}
              onChange={(event) => selectImage(event.target.files?.[0])}
            />
            <button
              type="button"
              className="c23-attach-button"
              disabled={!canAttachImage || busy}
              aria-label={text('enquiry.camera')}
              title={canAttachImage ? text('enquiry.camera') : attachmentUnavailableMessage}
              onClick={() => cameraInput.current?.click()}
            >
              <Camera className="icon" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="c23-attach-button"
              disabled={!canAttachImage || busy}
              aria-label={text('enquiry.gallery')}
              title={canAttachImage ? text('enquiry.gallery') : attachmentUnavailableMessage}
              onClick={() => galleryInput.current?.click()}
            >
              <ImagePlus className="icon" aria-hidden="true" />
            </button>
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
            <button type="submit" className="c23-send-button" disabled={busy || !reply.trim()} aria-label={text('enquiry.sendMessage')}>
              <Send className="icon" aria-hidden="true" />
              <span>{busy ? text('enquiry.sending') : text('enquiry.sendMessage')}</span>
            </button>
            <small className="c23-attachment-status">
              {canAttachImage ? text('enquiry.imageGuidance') : attachmentUnavailableMessage}
            </small>
          </form>
        </>
      ) : null}
    </motion.main>
  )
}

function PharmacyMedicineEnquiriesScreen({
  token,
  enquiryId,
  apiFetch = ownerApiFetch,
  basePath = '/dashboard/medicine-enquiries',
  previewMode = false,
}: {
  token: string
  enquiryId?: string
  apiFetch?: typeof ownerApiFetch
  basePath?: string
  previewMode?: boolean
}) {
  const navigate = useNavigate()
  const [enquiries, setEnquiries] = useState<MedicineEnquirySummary[]>([])
  const [enquiry, setEnquiry] = useState<MedicineEnquiry | null>(null)
  const [reply, setReply] = useState('')
  const [filter, setFilter] = useState<'open' | 'answered' | 'all'>('open')
  const [loading, setLoading] = useState(true)
  const [threadLoading, setThreadLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [threadError, setThreadError] = useState('')

  const loadEnquiries = useCallback(async () => {
    setLoading(true)
    try {
      const response = await apiFetch('/api/owner/medicine-enquiries', token)
      const result = await response.json() as MedicineEnquirySummary[] & { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not load pharmacy medicine enquiries.')
      setEnquiries(result)
      setError('')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load pharmacy medicine enquiries.')
    } finally {
      setLoading(false)
    }
  }, [apiFetch, token])

  const loadThread = useCallback(async (id: string | number) => {
    const parsedId = Number(id)
    if (!Number.isSafeInteger(parsedId) || parsedId < 1) {
      setEnquiry(null)
      setThreadError('This enquiry link is invalid.')
      setThreadLoading(false)
      return
    }
    setThreadLoading(true)
    setThreadError('')
    try {
      const response = await apiFetch(`/api/owner/medicine-enquiries/${parsedId}`, token)
      const result = await response.json() as MedicineEnquiry & { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not open this enquiry.')
      setEnquiry(result)
    } catch (requestError) {
      setEnquiry(null)
      setThreadError(requestError instanceof Error ? requestError.message : 'Could not open this enquiry.')
    } finally {
      setThreadLoading(false)
    }
  }, [apiFetch, token])

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    void loadEnquiries()
  }, [loadEnquiries])

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    if (enquiryId) void loadThread(enquiryId)
  }, [enquiryId, loadThread])

  const sendReply = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!enquiry) return
    if (!reply.trim()) {
      setThreadError('Enter a reply of 1 to 2000 characters.')
      return
    }
    setBusy(true)
    setThreadError('')
    try {
      const response = await apiFetch(`/api/owner/medicine-enquiries/${enquiry.id}/messages`, token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: reply }),
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not send the pharmacy reply.')
      setReply('')
      await loadEnquiries()
      navigate(basePath)
    } catch (requestError) {
      setThreadError(requestError instanceof Error ? requestError.message : 'Could not send the pharmacy reply.')
    } finally {
      setBusy(false)
    }
  }

  const visibleEnquiries = enquiries.filter((item) => filter === 'all' || item.status === filter)
  const openCount = enquiries.filter((item) => item.status === 'open').length
  const answeredCount = enquiries.filter((item) => item.status === 'answered').length
  const threadView = Boolean(enquiryId)

  return (
    <section className={`owner-medicine-enquiries${threadView ? ' o22-reply-screen' : ''}`} aria-labelledby={threadView ? undefined : 'owner-enquiries-title'}>
      {threadView ? (
        <>
          <header className="o22-reply-header">
            <button type="button" aria-label="Return to enquiries" onClick={() => navigate(basePath)}><ArrowLeft aria-hidden="true" /></button>
            <div><p>PHARMACY WORKSPACE</p><h1>Reply to enquiry</h1></div>
          </header>
          <section className="o22-customer-card" aria-label="Selected customer enquiry">
            <span className="o22-customer-avatar" aria-hidden="true">C</span>
            <span><strong>Customer enquiry</strong><small>{enquiry?.pharmacyName ?? 'Private conversation'}</small></span>
            {enquiry && <span className={`medicine-enquiry-status ${enquiry.status}`}>{enquiry.status === 'answered' ? 'Answered' : 'Open'}</span>}
          </section>
          {threadLoading ? (
            <p className="medicine-enquiry-hint" role="status">Loading conversation…</p>
          ) : !enquiry ? (
            <div className="medicine-enquiry-hint" role="alert">
              <p>{threadError || 'This enquiry could not be opened.'}</p>
              {Number.isSafeInteger(Number(enquiryId)) && Number(enquiryId) > 0 && (
                <button type="button" className="quiet-action" onClick={() => void loadThread(enquiryId!)}>
                  Try again
                </button>
              )}
              <button type="button" className="quiet-action" onClick={() => navigate(basePath)}>Return to enquiries</button>
            </div>
          ) : (
            <>
              {threadError && <p className="owner-form-error" role="alert">{threadError}</p>}
              {enquiry.messages.length ? (
                <MedicineEnquiryMessages
                  messages={enquiry.messages}
                  token={token}
                  endpoint="/api/owner/medicine-enquiries/attachments"
                  compact
                />
              ) : (
                <p className="c23-no-messages">This conversation has no messages yet.</p>
              )}
            </>
          )}
          {enquiry && !threadLoading && (
            <form className="o22-reply-form" onSubmit={sendReply}>
              <label htmlFor="owner-enquiry-reply">Your reply</label>
              <textarea
                id="owner-enquiry-reply"
                required
                maxLength={2000}
                value={reply}
                onChange={(event) => setReply(event.target.value)}
                placeholder="Type a response about product availability…"
              />
              <p className="o22-reply-warning"><BadgeAlert aria-hidden="true" />Do not issue an automatic recommendation or approve dispensing through an enquiry.</p>
              <button type="submit" className="accept-action" disabled={busy || !reply.trim()}>
                <Send className="icon" />{busy ? 'Sending…' : 'Send reply'}
              </button>
            </form>
          )}
        </>
      ) : (
        <>
          <div className="owner-medicine-enquiries-heading">
            <div>
              <span className="owner-enquiries-eyebrow">CUSTOMER SUPPORT</span>
              <h1 id="owner-enquiries-title">Customer enquiries</h1>
              <p>Respond to customers who selected this pharmacy.</p>
            </div>
            <button type="button" className="quiet-action" disabled={loading} onClick={() => void loadEnquiries()}>Refresh</button>
          </div>
          <p className="medicine-enquiry-disclaimer">Replies do not authorize dispensing prescription-only medicines. Follow the existing prescription verification process.</p>
        </>
      )}
      {!threadView && (
        <>
          {error && (
            <div className="owner-enquiry-load-error" role="alert">
              <p>{error}</p>
              <button type="button" className="quiet-action" disabled={loading} onClick={() => void loadEnquiries()}>
                {loading ? 'Retrying…' : 'Retry'}
              </button>
            </div>
          )}
          <div className="owner-medicine-enquiries-layout">
            <section className="medicine-enquiry-list-panel" aria-label="Customer enquiries">
              <div className="owner-enquiry-filter-tabs" role="group" aria-label="Filter customer enquiries">
                <button type="button" className={filter === 'open' ? 'active' : ''} aria-pressed={filter === 'open'} onClick={() => setFilter('open')}>Awaiting reply <span>{openCount}</span></button>
                <button type="button" className={filter === 'answered' ? 'active' : ''} aria-pressed={filter === 'answered'} onClick={() => setFilter('answered')}>Replied <span>{answeredCount}</span></button>
                <button type="button" className={filter === 'all' ? 'active' : ''} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All <span>{enquiries.length}</span></button>
              </div>
              {loading && enquiries.length === 0 ? (
                <p className="medicine-enquiry-hint" role="status">Loading enquiries…</p>
              ) : visibleEnquiries.length ? (
                <div className="medicine-enquiry-list">
                  {visibleEnquiries.map((item) => {
                    const updatedAt = new Date(item.updatedAt)
                    const updatedAtLabel = Number.isNaN(updatedAt.getTime())
                      ? 'Time unavailable'
                      : updatedAt.toLocaleString()
                    const preview = item.lastMessage?.trim().replace(/\s+/g, ' ') || 'No message preview available.'
                    return (
                      <button
                        type="button"
                        key={item.id}
                        className="medicine-enquiry-list-item owner-enquiry-card"
                        aria-label={`Open ${item.status === 'answered' ? 'replied' : 'awaiting reply'} customer enquiry ${item.id}`}
                        onClick={() => navigate(previewMode ? `${basePath}?enquiryId=${item.id}` : `${basePath}/${item.id}`)}
                      >
                        <span className="medicine-enquiry-list-icon"><MessageCircle className="icon" aria-hidden="true" /></span>
                        <span className="medicine-enquiry-list-copy">
                          <strong>{item.lastSenderRole === 'customer' ? 'Customer follow-up' : 'Customer enquiry'} · #{item.id}</strong>
                          <small className="owner-enquiry-preview">{preview}</small>
                          <time dateTime={Number.isNaN(updatedAt.getTime()) ? undefined : updatedAt.toISOString()}>{updatedAtLabel}</time>
                        </span>
                        <span className={`medicine-enquiry-status ${item.status}`}>{item.status === 'answered' ? 'Replied' : 'Awaiting reply'}</span>
                      </button>
                    )
                  })}
                </div>
              ) : loading ? (
                <p className="medicine-enquiry-hint" role="status">Refreshing enquiries…</p>
              ) : (
                <div className="owner-enquiry-empty">
                  <span className="medicine-enquiry-list-icon"><MessageCircle className="icon" aria-hidden="true" /></span>
                  <strong>{filter === 'all' ? 'No customer enquiries yet' : `No ${filter === 'open' ? 'awaiting reply' : 'replied'} enquiries`}</strong>
                  <p>{filter === 'all' ? 'New customer questions for this pharmacy will appear here.' : 'Try another filter to see more conversations.'}</p>
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </section>
  )
}

function MedicineEnquiryMessages({
  messages,
  token,
  endpoint,
  compact = false,
  scrollToLatest = false,
  locale = 'en',
}: {
  messages: MedicineEnquiryMessage[]
  token: string
  endpoint: string
  compact?: boolean
  scrollToLatest?: boolean
  locale?: CustomerLocale
}) {
  const messagesContainer = useRef<HTMLDivElement>(null)
  const pinnedToLatest = useRef(true)
  const lastMessageId = messages[messages.length - 1]?.id

  const scrollToLatestMessage = () => {
    const container = messagesContainer.current
    if (scrollToLatest && pinnedToLatest.current && container) {
      container.scrollTop = container.scrollHeight
    }
  }

  useLayoutEffect(() => {
    if (!scrollToLatest || !messagesContainer.current) return
    pinnedToLatest.current = true
    messagesContainer.current.scrollTop = messagesContainer.current.scrollHeight
  }, [lastMessageId, messages.length, scrollToLatest])

  return (
    <div
      ref={messagesContainer}
      className={`medicine-enquiry-messages${compact ? ' compact' : ''}`}
      aria-live="polite"
      aria-label={customerText(locale, 'enquiry.conversation')}
      onScroll={(event) => {
        const container = event.currentTarget
        pinnedToLatest.current = container.scrollHeight - container.scrollTop - container.clientHeight < 100
      }}
    >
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
                <MedicineEnquiryAttachmentImage
                  key={attachment.id}
                  attachment={attachment}
                  token={token}
                  endpoint={endpoint}
                  onLoaded={scrollToLatest ? scrollToLatestMessage : undefined}
                />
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
  onLoaded,
}: {
  attachment: MedicineEnquiryAttachment
  token: string
  endpoint: string
  onLoaded?: () => void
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
    ? <img className="medicine-enquiry-attachment" src={source} alt="Customer-provided medicine image" onLoad={onLoaded} />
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
          <BackButton fallback="/catalog" forceFallback />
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
          <div className="c10-cart-summary">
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
          </div>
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

function BackButton({ fallback = '/', forceFallback = false }: { fallback?: string; forceFallback?: boolean }) {
  const navigate = useNavigate()
  return (
    <button type="button" className="page-back-button" onClick={() => {
      if (!forceFallback && window.history.state?.idx > 0) navigate(-1)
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

type OwnerOrderQueue = 'pending' | 'in_progress' | 'completed'

const ownerOrderQueueStatuses: Record<OwnerOrderQueue, string[]> = {
  pending: ['pending'],
  in_progress: ['accepted', 'preparing', 'ready', 'out_for_delivery'],
  completed: ['delivered', 'declined', 'cancelled'],
}

function ownerOrderQueueForStatus(status: string | null): OwnerOrderQueue {
  if (status === 'in_progress' || ownerOrderQueueStatuses.in_progress.includes(status ?? '')) return 'in_progress'
  if (status === 'completed' || ownerOrderQueueStatuses.completed.includes(status ?? '')) return 'completed'
  return 'pending'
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

function OwnerOrderFulfillmentScreen({
  order,
  progressView = false,
  saving,
  note,
  handoffCode,
  handoffFeedback,
  onNoteChange,
  onAdvance,
  onVerifyHandoff,
  onHandoffCodeChange,
}: {
  order: CustomerOrder
  progressView?: boolean
  saving: boolean
  note: string
  handoffCode: string
  handoffFeedback: { message: string; attemptsRemaining?: number; lockedUntil?: string } | null
  onNoteChange: (value: string) => void
  onAdvance: (status: string) => void
  onVerifyHandoff: () => void
  onHandoffCodeChange: (value: string) => void
}) {
  const navigate = useNavigate()
  const currentStepIndex = orderSteps.indexOf(order.status)
  const nextStatusByCurrent: Record<string, { status: string; label: string }> = {
    accepted: { status: 'preparing', label: 'Start preparation' },
    preparing: { status: 'ready', label: 'Mark ready for dispatch' },
    ready: {
      status: 'out_for_delivery',
      label: order.fulfillmentMethod === 'pickup' ? 'Start pickup handoff' : 'Start delivery',
    },
  }
  const nextAction = nextStatusByCurrent[order.status]
  const formatEventTime = (value: string) => new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
  const futureStepCopy: Record<string, string> = {
    pending: 'Placement time unavailable',
    accepted: 'Awaiting pharmacy acceptance',
    preparing: 'Not started',
    ready: 'Awaiting preparation',
    out_for_delivery: order.fulfillmentMethod === 'pickup' ? 'Awaiting pickup handoff' : 'Awaiting dispatch',
    delivered: order.fulfillmentMethod === 'pickup' ? 'Verify customer pickup code' : 'Verify customer handoff code',
  }
  const parsedLockUntil = handoffFeedback?.lockedUntil ? Date.parse(handoffFeedback.lockedUntil) : Number.NaN
  const verificationLocked = Boolean(handoffFeedback?.lockedUntil)
  const lockUntilLabel = Number.isFinite(parsedLockUntil)
    ? new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(parsedLockUntil)
    : null

  return (
    <section className={`o09-fulfillment-screen${progressView ? ' o32-order-progress-screen' : ''}`}>
      <header className="o09-header">
        <BackButton fallback="/dashboard/orders?status=in_progress" />
        <div>
          <span>PHARMACY WORKSPACE</span>
          <h1>Order fulfillment</h1>
          <p>{progressView && order.status === 'accepted' ? 'Accepted order · preparation has not started.' : 'Recorded fulfillment timeline'}</p>
        </div>
      </header>

      <article className={`o09-status-hero ${order.status}`}>
          <span>ORDER #{order.orderNumber}</span>
          <strong>{orderStatusLabelForOrder(order, order.status)}</strong>
          <small>
            {order.items.length} {order.items.length === 1 ? 'item' : 'items'} · {order.paymentMethod === 'Cash on Delivery' ? 'COD' : order.paymentMethod === 'UPI Payment' ? 'UPI' : order.paymentMethod}
          </small>
          <span className="o09-hero-icon" aria-hidden="true">
            {order.status === 'out_for_delivery' ? <Truck className="icon" /> : <PackageCheck className="icon" />}
          </span>
        </article>

        <section className="o09-order-context" aria-label="Order details">
          <div>
            <strong>{order.customerName || 'Customer'}</strong>
            {order.customerPhone && <span>{order.customerPhone}</span>}
          </div>
          <div>
            <strong>{order.fulfillmentMethod === 'pickup' ? 'Pickup location' : 'Delivery address'}</strong>
            <span>{formatOrderLocation(order)}</span>
          </div>
        </section>

        <section className="o09-timeline-card" aria-labelledby="o09-timeline-title">
          <h2 id="o09-timeline-title">Order progress</h2>
          <div className="o09-timeline" aria-label="Recorded order status history">
            {orderSteps.map((status, index) => {
              const event = order.events.find((entry) => entry.status === status)
              const active = order.status === status
              const completed = Boolean(event) && (!active || order.status === 'delivered')
              const isFuture = index > currentStepIndex
              return (
                <div
                  className={`o09-timeline-step${completed ? ' reached' : ''}${active ? ' current' : ''}`}
                  aria-current={active ? 'step' : undefined}
                  key={status}
                >
                  <span className="o09-timeline-marker">
                    {completed ? <Check className="icon" /> : active && status === 'out_for_delivery' ? <Truck className="icon" /> : active ? <span className="o09-timeline-current-dot" /> : !event ? <Clock3 className="icon" /> : null}
                  </span>
                  <div>
                    <strong>{orderStatusLabelForOrder(order, status)}</strong>
                    {event
                      ? <small>{formatEventTime(event.createdAt)}</small>
                      : isFuture && <small>{futureStepCopy[status]}</small>}
                    {event?.note && <small className="o09-event-note">{event.note}</small>}
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        {order.status === 'out_for_delivery' ? (
          <div className="o10-inline-verification">
            <section className="o10-verification-card" aria-labelledby="o10-confirmation-title">
              <header className="o10-confirmation-heading">
                <span><ShieldCheck className="icon" aria-hidden="true" /></span>
                <div>
                  <small>SECURE HANDOFF</small>
                  <h2 id="o10-confirmation-title">Confirm {order.fulfillmentMethod === 'pickup' ? 'pickup' : 'delivery'}</h2>
                  <p>Order #{order.orderNumber} · Enter the six-digit code provided at handoff.</p>
                </div>
                <strong className="o10-handoff-status">{orderStatusLabelForOrder(order, order.status)}</strong>
              </header>
              <form
                className="o10-verification-form"
                onSubmit={(event) => {
                  event.preventDefault()
                  if (!saving && !verificationLocked && handoffCode.length === 6) onVerifyHandoff()
                }}
              >
                <label className="o10-code-field">
                  {order.fulfillmentMethod === 'pickup' ? 'Customer pickup code' : 'Customer delivery code'}
                  <span className={`o10-code-entry${saving || verificationLocked ? ' disabled' : ''}`}>
                    <span className="o10-code-digits" aria-hidden="true">
                      {Array.from({ length: 6 }, (_, index) => (
                        <span className={index === handoffCode.length && !verificationLocked ? 'current' : ''} key={index}>
                          {handoffCode[index] ?? ''}
                        </span>
                      ))}
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      aria-label="Customer handoff code"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      required
                      value={handoffCode}
                      disabled={saving || verificationLocked}
                      onChange={(event) => onHandoffCodeChange(event.target.value)}
                      placeholder="Enter code provided at handoff"
                    />
                  </span>
                </label>
                {handoffFeedback && (
                  <p className="o10-verification-error" role="alert">
                    {handoffFeedback.message}
                    {handoffFeedback.attemptsRemaining !== undefined && handoffFeedback.attemptsRemaining > 0 &&
                      ` ${handoffFeedback.attemptsRemaining} attempt${handoffFeedback.attemptsRemaining === 1 ? '' : 's'} remaining.`}
                    {verificationLocked && lockUntilLabel && ` Try again after ${lockUntilLabel}.`}
                  </p>
                )}
                <button
                  type="submit"
                  className="o09-primary-action"
                  disabled={saving || verificationLocked || handoffCode.length !== 6}
                >
                  {saving ? 'Verifying…' : order.fulfillmentMethod === 'pickup' ? 'Verify and complete pickup' : 'Verify and complete delivery'}
                </button>
              </form>
              <p className="o10-verification-warning">
                <BadgeAlert className="icon" aria-hidden="true" />
                Only complete at physical handoff. Failed attempts are limited and may temporarily lock verification.
              </p>
              <div className="o10-payment-card" role="group" aria-label="Order payment status">
                <div><span>Payment status</span><strong className={`o10-payment-pill ${order.paymentStatus}`}>{order.paymentStatus.replaceAll('_', ' ')}</strong></div>
                <p>Handoff verification is not payment gateway confirmation.</p>
              </div>
            </section>
          </div>
        ) : (
          <section className="o09-next-action-card" aria-label="Next permitted action">
            {nextAction ? (
              <>
              <p>Next permitted step</p>
              <label className="o09-transition-note">
                Optional update for the customer
                <textarea maxLength={500} rows={2} value={note} onChange={(event) => onNoteChange(event.target.value)} />
              </label>
              <button type="button" className="o09-primary-action" disabled={saving} onClick={() => onAdvance(nextAction.status)}>
                {saving ? 'Saving…' : nextAction.label}
              </button>
              </>
            ) : (
              <p role="status">No fulfillment action is available for this order status.</p>
            )}
          </section>
        )}
        {progressView && (
          <>
            <p className="o32-transition-guidance"><ShieldCheck className="icon" aria-hidden="true" />Only the next action allowed for this order status can be saved. The server validates every transition.</p>
            <button type="button" className="o32-back-queue" onClick={() => navigate('/dashboard/orders?status=in_progress')}>Back to order queue</button>
          </>
        )}
    </section>
  )
}

function OwnerOrderReviewScreen({
  order,
  saving,
  onAccept,
  onOpenDecline,
}: {
  order: CustomerOrder
  saving: boolean
  onAccept: () => void
  onOpenDecline: () => void
}) {
  const formatPrice = (amount: number) => `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
  const paymentStatus = order.paymentStatus.replaceAll('_', ' ')
  const placedAt = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(order.createdAt))

  return (
    <section className="o08-review-screen" aria-labelledby="o08-review-title">
      <header className="o08-review-header">
        <BackButton fallback="/dashboard/orders?status=pending" />
        <div>
          <span>PHARMACY WORKSPACE</span>
          <h1 id="o08-review-title">Review order <strong>#{order.orderNumber}</strong></h1>
        </div>
      </header>

      <article className="o08-order-summary">
        <div className="o08-order-summary-top">
          <span className="order-status-pill pending">Pending</span>
          <time dateTime={order.createdAt}>{placedAt}</time>
        </div>
        <strong>{order.fulfillmentMethod === 'pickup' ? 'Pharmacy pickup' : 'Delivery'} · {order.paymentMethod}</strong>
        <span>{order.customerName || 'Customer'}{order.customerPhone ? ` · ${order.customerPhone}` : ''}</span>
        <div className="o08-delivery-address">
          <MapPin className="icon" aria-hidden="true" />
          <div>
            <strong>{order.fulfillmentMethod === 'pickup' ? 'Pickup location' : 'Delivery address'}</strong>
            <span>{formatOrderLocation(order)}</span>
          </div>
        </div>
      </article>

      <section className="o08-order-items" aria-label="Order items">
        {order.items.map((item) => (
          <article className="o08-order-item" key={item.orderItemId}>
            <span className="o08-item-icon"><Pill className="icon" aria-hidden="true" /></span>
            <div className="o08-item-description">
              <strong>{item.name}</strong>
              <span>{formatOrderItemQuantity(item)} · {formatPrice(item.unitPrice)} each</span>
              {item.prescriptionRequired && <small>Prescription required{item.prescriptionId ? ` · #${item.prescriptionId}` : ''}</small>}
            </div>
            <strong className="o08-item-total">{formatPrice(item.lineTotal)}</strong>
          </article>
        ))}
      </section>

      <section className="o08-order-totals" aria-label="Order total and payment">
        <div><span>Items total</span><strong>{formatPrice(order.subtotal)}</strong></div>
        {order.discountAmount > 0 && <div><span>{order.discountCode ? `Discount · ${order.discountCode}` : 'Discount'}</span><strong>−{formatPrice(order.discountAmount)}</strong></div>}
        <div><span>Tax</span><strong>{formatPrice(order.taxAmount)}</strong></div>
        <div><span>Delivery fee</span><strong>{formatPrice(order.deliveryFee)}</strong></div>
        <div><span>Payment status</span><strong className={`o08-payment-status ${paymentStatus}`}>{paymentStatus}</strong></div>
        <div className="o08-order-grand-total"><span>Order total</span><strong>{formatPrice(order.total)}</strong></div>
      </section>

      <p className="o08-review-guidance">
        <ShieldCheck className="icon" aria-hidden="true" />
        Accept only when inventory and order requirements are met.
      </p>

      <footer className="o08-decision-bar">
        <div className="o08-decision-buttons">
          <button type="button" className="o08-secondary-button" onClick={onOpenDecline} disabled={saving}>Decline</button>
          <button type="button" className="o08-accept-button" onClick={onAccept} disabled={saving}>
            {saving ? 'Accepting…' : 'Accept order'}
          </button>
        </div>
      </footer>
    </section>
  )
}

const ownerOrderDeclineReasons = [
  { value: 'out_of_stock', label: 'Out of stock' },
  { value: 'prescription_issue', label: 'Prescription could not be verified' },
  { value: 'fulfillment_unavailable', label: 'Delivery or pickup unavailable' },
  { value: 'unable_to_fulfill', label: 'Unable to meet order requirements' },
  { value: 'other', label: 'Other' },
] as const

function OwnerOrderDeclineScreen({
  order,
  saving,
  onConfirm,
}: {
  order: CustomerOrder
  saving: boolean
  onConfirm: (reason: string) => void
}) {
  const navigate = useNavigate()
  const [reasonType, setReasonType] = useState('')
  const [details, setDetails] = useState('')
  const selectedReason = ownerOrderDeclineReasons.find((reason) => reason.value === reasonType)
  const detailText = details.trim()
  const reason = selectedReason
    ? detailText ? `${selectedReason.label}: ${detailText}` : selectedReason.label
    : ''
  const needsDetails = reasonType === 'other'
  const valid = Boolean(selectedReason) &&
    (!needsDetails || detailText.length >= 3) &&
    reason.length <= 500

  return (
    <section className="o11-decline-screen" aria-labelledby="o11-decline-title">
      <header className="o11-decline-header">
        <BackButton fallback={`/dashboard/orders/${order.id}`} />
        <div><span>PHARMACY WORKSPACE</span><h1 id="o11-decline-title">Decline order</h1></div>
      </header>

      <article className="o11-decline-order-card">
        <span className="o11-decline-lock"><LockKeyhole className="icon" aria-hidden="true" /></span>
        <div><strong>Order #{order.orderNumber}</strong><small>Pending · ₹{order.total.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</small></div>
        <span className="order-status-pill pending">Pending</span>
      </article>

      <form className="o11-decline-form" onSubmit={(event) => {
        event.preventDefault()
        if (valid && !saving) onConfirm(reason)
      }}>
        <label>
          Reason
          <select required value={reasonType} onChange={(event) => setReasonType(event.target.value)}>
            <option value="">Select reason</option>
            {ownerOrderDeclineReasons.map((option) => (
              <option value={option.value} key={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
        <label>
          Details{needsDetails ? ' (required)' : ' (optional)'}
          <textarea
            maxLength={450}
            rows={3}
            required={needsDetails}
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            placeholder="Explain why you cannot fulfill this order"
          />
        </label>
        <p className="o11-decline-warning">
          <BadgeAlert className="icon" aria-hidden="true" />
          The customer receives the recorded reason; stock and refund changes follow server rules.
        </p>
        <footer className="o11-decline-actions">
          <button type="button" className="o11-back-action" onClick={() => navigate(`/dashboard/orders/${order.id}`)} disabled={saving}>Go back</button>
          <button type="submit" className="o11-confirm-action" disabled={!valid || saving}>
            {saving ? 'Declining…' : 'Confirm decline'}
          </button>
        </footer>
      </form>
    </section>
  )
}

function OwnerOrderDeclinedScreen({ order }: { order: CustomerOrder }) {
  const navigate = useNavigate()
  const declineEvent = [...order.events].reverse().find((event) => event.status === 'declined')
  const refund = order.returnRequests.find((request) => request.type === 'cancellation')

  return (
    <section className="o11-declined-screen" aria-labelledby="o11-declined-title">
      <BackButton fallback="/dashboard/orders?status=completed" />
      <div className="o11-declined-content">
        <span className="o11-declined-icon"><Check className="icon" aria-hidden="true" /></span>
        <span className="o11-eyebrow">ORDER #{order.orderNumber}</span>
        <h1 id="o11-declined-title">Order declined</h1>
        <p>This order is closed and has moved out of the pending queue.</p>
        {declineEvent?.note && <blockquote>{declineEvent.note}</blockquote>}
        {refund?.refundStatus === 'pending_reconciliation' && (
          <p className="o11-refund-note">A refund of ₹{refund.refundAmount.toLocaleString('en-IN', { maximumFractionDigits: 2 })} is awaiting payment reconciliation.</p>
        )}
        <button type="button" className="o11-queue-button" onClick={() => navigate('/dashboard/orders?status=completed')}>View completed orders</button>
      </div>
    </section>
  )
}

function OwnerOrderDeliveredScreen({
  order,
  previewMode = false,
}: {
  order: Pick<CustomerOrder, 'orderNumber' | 'fulfillmentMethod' | 'events' | 'paymentStatus' | 'paymentMethod'>
  previewMode?: boolean
}) {
  const navigate = useNavigate()
  const deliveredEvent = [...order.events].reverse().find((event) => event.status === 'delivered')
  const deliveredTimestamp = deliveredEvent ? Date.parse(deliveredEvent.createdAt) : Number.NaN
  const deliveredAt = Number.isFinite(deliveredTimestamp)
    ? new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(deliveredTimestamp))
    : 'Time unavailable'
  const isPickup = order.fulfillmentMethod === 'pickup'

  return (
    <section className="o33-delivered-screen" aria-labelledby="o33-delivered-title" role="status">
      <header className="o09-header">
        <BackButton fallback="/dashboard/orders?status=completed" />
        <div><span>PHARMACY WORKSPACE</span><h1>{isPickup ? 'Pickup completed' : 'Delivery completed'}</h1></div>
      </header>
      <div className="o33-completion-heading">
        <span className="o33-delivered-icon"><Check className="icon" aria-hidden="true" /></span>
        <h2 id="o33-delivered-title">Handoff complete</h2>
        <p>{previewMode ? 'Illustrative successful verification state' : 'Customer handoff verified'}</p>
      </div>
      <article className="o33-delivered-card">
        <div><span>Order</span><strong>#{order.orderNumber}</strong></div>
        <div><span>Fulfillment</span><strong className="o33-result-pill">{isPickup ? 'Collected' : 'Delivered'}</strong></div>
        <div><span>{isPickup ? 'Pickup code' : 'Delivery code'}</span><strong className="o33-result-pill">{deliveredEvent ? 'Verified' : 'Verification record unavailable'}</strong></div>
        <div className="o33-payment-row">
          <span>Payment status</span>
          <div>
            <strong className={`o10-payment-pill ${order.paymentStatus}`}>{order.paymentStatus.replaceAll('_', ' ')}</strong>
            <small>{order.paymentMethod}</small>
          </div>
        </div>
        <p className="o33-delivered-time">{deliveredAt}</p>
      </article>
      <p className="o33-completion-note"><ShieldCheck className="icon" aria-hidden="true" />Delivery completion does not automatically verify payment. Inventory and status events are recorded by the backend.</p>
      <button type="button" className="o09-text-action o33-invoices-action" onClick={() => navigate('/dashboard/invoices')}>
        View invoices and transactions
      </button>
      <button type="button" className="o11-queue-button o33-queue-button" onClick={() => navigate('/dashboard/orders?status=completed')}>
        Return to order queue
      </button>
    </section>
  )
}

function OrderNotificationsPage({
  session,
  isOwner,
  nativePush,
}: {
  session: AccountSession
  isOwner: boolean
  nativePush: ReturnType<typeof useNativePushNotifications>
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

  useLiveNotificationUpdates(`${endpoint}/stream`, session.token, fetcher, () => { void loadNotifications() })
  useRetryingPolling(loadNotifications)
  useEffect(() => {
    const refresh = () => { void loadNotifications() }
    window.addEventListener('pharma:push-notification', refresh)
    return () => window.removeEventListener('pharma:push-notification', refresh)
  }, [loadNotifications])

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
    if (isOwner && notification.referenceType === 'medicine_enquiry') {
      return `/dashboard/medicine-enquiries/${notification.referenceId}`
    }
    if (isOwner && notification.referenceType === 'subscription_payment_request') {
      return '/dashboard/subscription'
    }
    if (isOwner) return null
    if (notification.referenceType === 'medicine_enquiry') return `/medicine-enquiries/${notification.referenceId}`
    if (notification.referenceType === 'medicine') return `/product/${notification.referenceId}`
    return null
  }

  const setNotificationReadState = async (notification: OrderNotification, isRead: boolean) => {
    if (notification.isRead === isRead) return true
    try {
      const response = await fetcher(
        `${endpoint}/${notification.id}`,
        session.token,
        { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ isRead }) },
      )
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not update this notification.')
      setNotifications((current) => current.map((item) =>
        item.id === notification.id ? { ...item, isRead } : item,
      ))
      setUnreadCount((current) => Math.max(0, current + (isRead ? -1 : 1)))
      setError('')
      return true
    } catch (requestError) {
      setError(requestError instanceof Error
        ? requestError.message
        : 'Could not update this notification. Check your connection and try again.')
      return false
    }
  }

  const markAllRead = async () => {
    try {
      const response = await fetcher(`${endpoint}/read-all`, session.token, { method: 'PATCH' })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not mark notifications as read.')
      setNotifications((current) => current.map((notification) => ({ ...notification, isRead: true })))
      setUnreadCount(0)
      setError('')
    } catch (requestError) {
      setError(requestError instanceof Error
        ? requestError.message
        : 'Could not mark notifications as read. Check your connection and try again.')
    }
  }

  const openNotification = async (notification: OrderNotification) => {
    const target = getNotificationTarget(notification)
    if (!target) {
      setError('This notification does not have a valid destination.')
      return
    }
    setError('')
    if (!await setNotificationReadState(notification, true)) return
    navigate(target)
  }

  return (
    <main className={`screen customer-page-screen notifications-screen ${isOwner ? 'owner-notifications-screen' : 'c25-notifications-screen'}`}>
      {!isOwner && (
        <header className="c25-notifications-header">
          <BackButton fallback="/" />
          <div>
            <p className="eyebrow">CUSTOMER</p>
            <h1>Notifications</h1>
          </div>
        </header>
      )}
      {(!isOwner || error) && (
        <div className={`notification-toolbar${isOwner ? ' owner-notification-toolbar' : ' c25-notification-toolbar'}`}>
          {!isOwner && (
            <>
              <span>{unreadCount} unread</span>
              <button type="button" className="quiet-action" disabled={unreadCount === 0} onClick={() => void markAllRead()}>
                Mark all as read
              </button>
            </>
          )}
          {error && <button type="button" className="quiet-action" onClick={() => void loadNotifications()}>Retry</button>}
        </div>
      )}
      {error && <p className="owner-form-error" role="alert">{error}</p>}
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
      {nativePush.isNative && (
        <aside className="c25-push-notice" aria-live="polite">
          <BellRing className="icon" aria-hidden="true" />
          <div>
            <p>
              {nativePush.status === 'enabled'
                ? 'Push notifications are enabled for this device.'
                : nativePush.status === 'denied'
                  ? 'Push permission is off for this device.'
                  : 'Enable push notifications on this device.'}
            </p>
            {nativePush.status !== 'enabled' && (
              <button type="button" className="quiet-action" disabled={nativePush.status === 'requesting'} onClick={() => void nativePush.enablePush()}>
                {nativePush.status === 'requesting' ? 'Enabling…' : nativePush.status === 'denied' ? 'Try again' : 'Enable push'}
              </button>
            )}
            {nativePush.error && <p role="alert">{nativePush.error}</p>}
          </div>
        </aside>
      )}
      {isOwner ? (
        loading && !notifications.length ? (
          <p className="inventory-note" role="status">Loading notifications…</p>
        ) : notifications.length ? (
          <div className="notification-inbox-list">
            {notifications.map((notification) => (
              <article className="notification-entry" key={notification.id}>
                <button
                  type="button"
                  className={`notification-card ${notification.isRead ? 'read' : 'unread'}`}
                  onClick={() => void openNotification(notification)}
                >
                  <span className="notification-card-icon">
                    {notification.referenceType === 'subscription_payment_request'
                      ? <CreditCard className="icon" />
                      : <BellRing className="icon" />}
                  </span>
                  <span className="notification-card-content">
                    <strong>{notification.title}</strong>
                    <span>{notification.message}</span>
                    {notification.referenceType === 'sales_order' ? (
                      <small>
                        {notification.orderNumber} · Current status: {orderStatusLabel[notification.currentStatus ?? ''] ?? notification.currentStatus}
                      </small>
                    ) : (
                      <small>
                        {notification.referenceType === 'medicine_enquiry'
                          ? 'Customer medicine enquiry'
                          : notification.referenceType === 'subscription_payment_request'
                            ? 'Pharmacy subscription'
                            : `${notification.medicineName ?? 'Medicine'} · Open the current catalog`}
                      </small>
                    )}
                    <small>{new Date(notification.eventTime ?? notification.createdAt).toLocaleString()}</small>
                  </span>
                  {!notification.isRead && <span className="notification-unread-dot" aria-label="Unread" />}
                </button>
              </article>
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
            {filter === 'unread' ? 'Unread updates' : 'Recent activity'}
          </p>
          {loading && !notifications.length ? (
            <p className="inventory-note" role="status">Loading notifications…</p>
          ) : visibleNotifications.length ? (
            <div className="notification-inbox-list">
              {visibleNotifications.map((notification) => {
                const NotificationIcon = notification.referenceType === 'sales_order'
                  ? notification.eventStatus === 'out_for_delivery' ? Truck : PackageCheck
                  : notification.referenceType === 'medicine_enquiry'
                    ? MessageCircle
                    : notification.referenceType === 'subscription_payment_request'
                      ? CreditCard
                      : BellRing
                const context = notification.referenceType === 'sales_order'
                  ? `Order${notification.orderNumber ? ` #${notification.orderNumber}` : ' reference unavailable'}${notification.currentStatus
                    ? ` · Current: ${orderStatusLabel[notification.currentStatus] ?? notification.currentStatus.replaceAll('_', ' ')}`
                    : ''}`
                  : notification.referenceType === 'medicine_enquiry'
                    ? `${notification.pharmacyName ?? 'Pharmacy name unavailable'} · Medicine enquiry`
                    : notification.referenceType === 'subscription_payment_request'
                      ? 'Pharmacy subscription'
                      : `${notification.medicineName ?? 'Medicine name unavailable'} · ${notification.type === 'stock_available' ? 'Stock available' : 'Refill reminder'}`
                return (
                  <article className={`notification-entry c25-notification-entry ${notification.isRead ? 'read' : 'unread'}`} key={notification.id}>
                    <button
                      type="button"
                      className={`notification-card c25-notification-card ${notification.isRead ? 'read' : 'unread'}`}
                      data-event-type={notification.type}
                      data-event-status={notification.eventStatus}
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
                    <button
                      type="button"
                      className={`notification-read-action c25-notification-read-action ${notification.isRead ? 'read' : 'unread'}`}
                      onClick={() => void setNotificationReadState(notification, !notification.isRead)}
                    >
                      Mark as {notification.isRead ? 'unread' : 'read'}
                    </button>
                  </article>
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
        body: JSON.stringify({
          language: settingsForm.language,
          theme: settingsForm.theme,
          textScale: settingsForm.textScale,
          orderNotificationsEnabled: settingsForm.orderNotificationsEnabled,
          refillRemindersEnabled: settingsForm.refillRemindersEnabled,
          stockAlertsEnabled: settingsForm.stockAlertsEnabled,
        }),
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
      async (position) => {
        const { latitude, longitude } = position.coords
        const accuracy = position.coords.accuracy
        if (!isAccurateAddressFix(accuracy)) {
          setError(addressAccuracyWarning(accuracy))
          setLocating(false)
          return
        }
        setAddressForm((current) => ({ ...current, latitude, longitude }))
        try {
          const suggestion = await getAddressSuggestion(latitude, longitude)
          setAddressForm((current) => ({
            ...current,
            locality: suggestion.locality || current.locality,
            city: suggestion.city || current.city,
            state: suggestion.state || current.state,
            postalCode: suggestion.postalCode || current.postalCode,
          }))
          setMessage(`GPS suggestions applied (device-reported accuracy about ${Math.round(accuracy)} m). Review them; your street address was left unchanged.`)
        } catch {
          setError('GPS coordinates were captured, but address suggestions could not be loaded. Complete the address manually.')
        } finally {
          setLocating(false)
        }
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
      async (position) => {
        const accuracy = position.coords.accuracy
        const accurateFix = isAccurateAddressFix(accuracy)
        const initialAddress = {
          ...emptyAddressForm(),
          isDefault: !profile?.addresses.length,
          latitude: accurateFix ? position.coords.latitude : null,
          longitude: accurateFix ? position.coords.longitude : null,
        }
        if (accurateFix) {
          try {
            Object.assign(initialAddress, await getAddressSuggestion(position.coords.latitude, position.coords.longitude))
            setMessage(`GPS suggestions applied (device-reported accuracy about ${Math.round(accuracy)} m). Review them and complete the street address.`)
          } catch {
            setError('GPS coordinates were captured, but address suggestions could not be loaded. Complete the address manually.')
          }
        } else {
          setError(addressAccuracyWarning(accuracy))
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
    const addressParts = (address.address ?? '').split(',').map((part) => part.trim()).filter(Boolean)
    const locality = addressParts.length > 1 ? addressParts.pop() ?? '' : ''
    setEditingAddressId(address.id)
    setAddressForm({
      label: address.label,
      contactPhone: address.contactPhone ?? '',
      address: addressParts.join(', '),
      locality,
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
    if ((addressForm.latitude === null) !== (addressForm.longitude === null)) {
      setError('Enter both latitude and longitude, or leave both blank.')
      return
    }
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
            {addressMode !== 'add' && !addressEditorOpen && (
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
                  <p>GPS requires permission. If you request suggestions, your coordinates and connection IP go directly to BigDataCloud. Confirm results before checkout.</p>
                </div>
              </>
            )}
            {(addressMode === 'add' || addressEditorOpen) && (
              <form className={`location-editor${addressMode === 'add' ? ' c31-address-form' : ' c27-address-edit-form'}`} onSubmit={saveAddress}>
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
                    <p className="profile-empty-location">
                      The free lookup sends your current coordinates and connection IP directly to{' '}
                      <a href="https://www.bigdatacloud.com/" target="_blank" rel="noreferrer">BigDataCloud</a> to provide and improve its geolocation service.
                      It can suggest area, city, state, and PIN, but not a street address. Lookup is skipped when device-reported accuracy is worse than 250 m. Review every suggestion; if the coordinates point somewhere else, correct your device location or enter the address manually.
                    </p>
                    <button type="button" className="c31-gps-button" onClick={captureCurrentLocation} disabled={locating}>
                      <MapPin className="icon" />
                      {locating ? 'Finding address…' : 'Use GPS location'}
                    </button>
                    {addressForm.latitude !== null && addressForm.longitude !== null && (
                      <p className="c31-gps-confirmation" role="status">
                        GPS captured ({addressForm.latitude.toFixed(5)}, {addressForm.longitude.toFixed(5)}). Enter the street address manually and confirm all suggestions.
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <div className="location-editor-heading">
                      <span className="location-editor-icon"><Pencil className="icon" /></span>
                      <div><h3>Edit address</h3><p>Update your saved delivery location.</p></div>
                    </div>
                    <div className="profile-input-grid c27-address-edit-grid">
                      <label>Address label<input required maxLength={60} placeholder="Home, work..." value={addressForm.label} onChange={(event) => setAddressForm({ ...addressForm, label: event.target.value })} /></label>
                      <label>Contact phone (optional)<input type="tel" inputMode="numeric" autoComplete="tel" maxLength={10} pattern="[6-9][0-9]{9}" placeholder="10-digit number" value={addressForm.contactPhone} onChange={(event) => setAddressForm({ ...addressForm, contactPhone: normalizeMobileNumber(event.target.value) })} /></label>
                      <label className="profile-field-wide">Street and house number<input maxLength={350} autoComplete="address-line1" placeholder="House number and street" value={addressForm.address} onChange={(event) => setAddressForm({ ...addressForm, address: event.target.value })} /></label>
                      <label className="profile-field-wide">Area or locality<input maxLength={120} autoComplete="address-line2" placeholder="Area or locality" value={addressForm.locality} onChange={(event) => setAddressForm({ ...addressForm, locality: event.target.value })} /></label>
                      <label>City<input autoComplete="address-level2" placeholder="City" value={addressForm.city} onChange={(event) => setAddressForm({ ...addressForm, city: event.target.value })} /></label>
                      <label>State<input autoComplete="address-level1" placeholder="State" value={addressForm.state} onChange={(event) => setAddressForm({ ...addressForm, state: event.target.value })} /></label>
                      <label className="profile-field-wide">Postal code<input inputMode="numeric" autoComplete="postal-code" maxLength={6} placeholder="6-digit PIN (optional)" value={addressForm.postalCode} onChange={(event) => setAddressForm({ ...addressForm, postalCode: event.target.value.replace(/\D/g, '').slice(0, 6) })} /></label>
                    </div>
                    <div className="c27-coordinate-section">
                      <div>
                        <strong>Map coordinates <span>Optional</span></strong>
                        <p>Leave both blank to use your written address only.</p>
                      </div>
                      <div className="profile-input-grid c27-coordinate-grid">
                        <label>Latitude (optional)<input type="number" step="any" min="-90" max="90" placeholder="e.g. 11.9401" value={addressForm.latitude ?? ''} onChange={(event) => setAddressForm({ ...addressForm, latitude: event.target.value === '' ? null : Number(event.target.value) })} /></label>
                        <label>Longitude (optional)<input type="number" step="any" min="-180" max="180" placeholder="e.g. 79.4861" value={addressForm.longitude ?? ''} onChange={(event) => setAddressForm({ ...addressForm, longitude: event.target.value === '' ? null : Number(event.target.value) })} /></label>
                      </div>
                    </div>
                    <button type="button" className="c27-edit-gps-button" onClick={captureCurrentLocation} disabled={locating}>
                      <MapPin className="icon" /><span><strong>{locating ? 'Finding address…' : 'Use current location'}</strong><small>Requests GPS and sends your coordinates and connection IP directly to BigDataCloud for suggestions.</small></span>
                    </button>
                    {addressForm.latitude !== null && addressForm.longitude !== null && <p className="profile-empty-location">Coordinates captured: {addressForm.latitude.toFixed(5)}, {addressForm.longitude.toFixed(5)}. Review the coordinates and suggested address fields.</p>}
                    <label className="profile-default-address"><input type="checkbox" checked={addressForm.isDefault} onChange={(event) => setAddressForm({ ...addressForm, isDefault: event.target.checked })} /> Set as default delivery address</label>
                  </>
                )}
                <div className="profile-address-actions">
                  <button type="submit" className={addressMode === 'add' ? 'c31-save-address-button' : 'c27-save-address-button'} disabled={busy || locating}>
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
              <span className="rating-badge" aria-label={`${averageRating.toFixed(1)} stars from ${reviewCount} verified reviews`}>
                <Star className="star-icon" />
                {averageRating.toFixed(1)}
                <small>{reviewCount}</small>
              </span>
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
              <ArrowLeftRight className="icon" aria-hidden="true" />
              <span>Compare exact listings</span>
            </button>
            <button type="button" className="c07-buy-now-button" disabled={!product.available || product.stock < 1} onClick={() => addProductToCart(true)}>
              <ShoppingBag className="icon" aria-hidden="true" />
              <span>Buy now</span>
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
            <label>
              Repeat every
              <span className="refill-interval-select">
                <select value={refillIntervalDays} onChange={(event) => setRefillIntervalDays(Number(event.target.value))}>
                  {[7, 14, 30, 60, 90, 180, 365].map((days) => <option key={days} value={days}>{days} days</option>)}
                </select>
              </span>
            </label>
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
          <header className="product-review-heading"><div><h3>Customer reviews</h3><p>{averageRating.toFixed(1)} average · {reviewCount} verified {reviewCount === 1 ? 'review' : 'reviews'}</p></div><button type="button" onClick={() => navigate(`/product/${product.id}/reviews`)}>See all</button></header>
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
  const [marketplace, setMarketplace] = useState<Pick<PublicPharmacyProfile, 'pickupAvailable' | 'deliveryAvailable' | 'deliveryFee' | 'upiQrAvailable'> | null>(null)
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
  const deliveryAvailable = marketplace !== null && marketplace.deliveryAvailable && marketplace.deliveryFee !== null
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
            deliveryAvailable: result.deliveryAvailable,
            deliveryFee: result.deliveryFee,
            upiQrAvailable: result.upiQrAvailable,
          })
          if (!result.upiQrAvailable) setPaymentMethod('Cash on Delivery')
          setFulfillmentMethod((current) => {
            if (current === 'pickup' && result.pickupAvailable) return 'pickup'
            if (current === 'delivery' && result.deliveryAvailable && result.deliveryFee !== null) return 'delivery'
            return result.deliveryAvailable && result.deliveryFee !== null ? 'delivery' : result.pickupAvailable ? 'pickup' : 'delivery'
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
          <button type="button" className={isSignUp ? 'active' : ''} aria-pressed={isSignUp} onClick={() => navigate('/account-type')}>Create account</button>
        </div>

        {connectionError && <p className="auth-error" role="alert">{connectionError}</p>}
        {requestError && <p className="auth-error" role="alert">{requestError}</p>}
        <form className="auth-form" onSubmit={submit}>
          {isSignUp && (
            <div className="auth-fields auth-signup-fields">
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

function StaffManagementScreen({
  token,
  apiFetch = ownerApiFetch,
  basePath = '/dashboard/staff',
  previewMode = false,
}: {
  token: string
  apiFetch?: typeof ownerApiFetch
  basePath?: string
  previewMode?: boolean
}) {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const addingStaff = searchParams.get('view') === 'new'
  const [staff, setStaff] = useState<PharmacyStaffRecord[]>([])
  const [fullName, setFullName] = useState(previewMode ? 'Kavya Menon' : '')
  const [email, setEmail] = useState(previewMode ? 'kavya.inventory@example.test' : '')
  const [phone, setPhone] = useState(previewMode ? '+91 90000 10040' : '')
  const [role, setRole] = useState<StaffRole>(previewMode ? 'inventory' : 'cashier')
  const [registration, setRegistration] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const loadStaff = useCallback(async () => {
    try {
      const response = await apiFetch('/api/owner/staff', token)
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not load pharmacy staff.')
      setStaff(result as PharmacyStaffRecord[])
      setError('')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load pharmacy staff.')
    } finally {
      setLoading(false)
    }
  }, [apiFetch, token])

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
      const response = await apiFetch('/api/owner/staff', token, {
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
    <section className={`staff-management-screen ${addingStaff ? 'o29-staff-form-screen' : 'o20-staff-screen'}`}>
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      {message && <p className="success-message" role="status">{message}</p>}
      {addingStaff ? (
        <>
          <header className="staff-screen-heading">
            <div>
              <button type="button" className="quiet-action" onClick={() => navigate(basePath)}><ArrowLeft className="icon" /> Back to staff</button>
              <p className="eyebrow">O29 · STAFF FORM</p>
              <h3>Add staff member</h3>
            </div>
          </header>
          <article className="staff-intro-card">
            <h3>Pharmacy-scoped account</h3>
            <p>New staff can access only the roles and records assigned to this pharmacy. They must replace the temporary password when they first sign in.</p>
          </article>
          <form className="staff-create-form" onSubmit={(event) => void createStaff(event)}>
            <div className="staff-form-grid">
              <label>Full name<input required minLength={2} maxLength={120} autoComplete="name" value={fullName} onChange={(event) => setFullName(event.target.value)} /></label>
              <label>Email<input type="email" required maxLength={254} autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
              <label>Phone (optional)<input type="tel" maxLength={40} value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
              <fieldset className="staff-role-picker">
                <legend>Choose role</legend>
                <div className="staff-role-options">
                  {([
                    ['cashier', 'Cashier', 'POS access', <ShoppingBag className="icon" key="cashier" />],
                    ['inventory', 'Inventory', 'Catalog, suppliers and purchasing', <Package className="icon" key="inventory" />],
                    ['pharmacist', 'Pharmacist', 'POS and enquiries; Rx subject to verification', <ShieldCheck className="icon" key="pharmacist" />],
                  ] as const).map(([value, label, description, icon]) => (
                    <label className={`staff-role-option ${role === value ? 'selected' : ''}`} key={value}>
                      <input type="radio" name="staff-role" value={value} checked={role === value} onChange={() => setRole(value)} />
                      <span className="staff-role-icon">{icon}</span>
                      <span><strong>{label}</strong><small>{description}</small></span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <p className="o29-boundary-note"><ShieldCheck className="icon" /> Staff cannot access other pharmacies. Owners retain privileged actions and approval decisions.</p>
              {role === 'pharmacist' && <label>Pharmacist registration number<input required minLength={2} maxLength={120} value={registration} onChange={(event) => setRegistration(event.target.value)} /></label>}
              <label>Temporary password<input type="password" required minLength={12} maxLength={128} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} /><small>At least 12 characters. The staff member must replace it at first sign-in.</small></label>
            </div>
            {role === 'pharmacist' && <p className="staff-credential-warning">Pharmacist-only clinical actions stay blocked until you verify the registration with the relevant professional register and record that decision.</p>}
            <button type="submit" className="primary-cta dark" disabled={saving}>{saving ? 'Creating…' : 'Create staff account'}</button>
          </form>
        </>
      ) : (
        <>
          <header className="staff-screen-heading">
            <div><p className="eyebrow">O20 · TEAM ACCESS</p><h3>Staff &amp; permissions</h3><p>Manage the people who support this pharmacy.</p></div>
            <button type="button" className="primary-cta dark" onClick={() => navigate(`${basePath}?view=new`)}><Plus className="icon" /> Add staff member</button>
          </header>
          <article className="staff-intro-card staff-owner-boundary">
            <ShieldCheck className="icon" />
            <div><h3>Owner-controlled access</h3><p>Only the pharmacy owner can add staff, change roles, verify pharmacist credentials, or approve purchase orders. Every staff account remains scoped to this pharmacy.</p></div>
          </article>
          <section className="staff-role-boundaries" aria-label="Staff role permissions">
            <article><span className="staff-role-icon"><User className="icon" /></span><div><h4>Cashier</h4><p>Point-of-sale tasks; no inventory or owner approvals.</p></div></article>
            <article><span className="staff-role-icon"><Package className="icon" /></span><div><h4>Inventory</h4><p>Medicines, stock, suppliers and purchase preparation; owner keeps approval.</p></div></article>
            <article><span className="staff-role-icon"><ShieldCheck className="icon" /></span><div><h4>Pharmacist</h4><p>Prescription review requires owner credential verification; enquiries never authorize dispensing.</p></div></article>
          </section>
          <section className="staff-list-section">
            <div className="staff-list-heading">
              <h3>Team accounts</h3>
              <span>{loading ? 'Loading…' : error && staff.length === 0 ? 'Unavailable' : `${staff.length} ${staff.length === 1 ? 'member' : 'members'}`}</span>
              <button type="button" className="quiet-action" disabled={loading} onClick={() => {
                setLoading(true)
                void loadStaff()
              }}>Refresh</button>
            </div>
            {loading ? <p className="medicine-enquiry-hint">Loading staff accounts…</p> : error && staff.length === 0 ? <p className="medicine-enquiry-hint">Could not load staff accounts. Use Refresh to try again.</p> : staff.length
              ? <div className="staff-list">{staff.map((member) => <StaffMemberCard key={member.id} staff={member} token={token} apiFetch={apiFetch} onUpdated={loadStaff} />)}</div>
              : <p className="compact-empty">No staff accounts have been added to this pharmacy.</p>}
          </section>
        </>
      )}
    </section>
  )
}

function StaffMemberCard({
  staff,
  token,
  apiFetch = ownerApiFetch,
  onUpdated,
}: {
  staff: PharmacyStaffRecord
  token: string
  apiFetch?: typeof ownerApiFetch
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
      const response = await apiFetch(`/api/owner/staff/${staff.id}`, token, {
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
        <div className="staff-member-identity">
          <span className="staff-role-icon">{staff.role === 'pharmacist' ? <ShieldCheck className="icon" /> : staff.role === 'inventory' ? <Package className="icon" /> : <User className="icon" />}</span>
          <div><h4>{staff.fullName}</h4><p>{staff.email}</p><small>{staff.role === 'cashier' ? 'Cashier' : staff.role === 'inventory' ? 'Inventory' : 'Pharmacist'}</small></div>
        </div>
        <div className="staff-card-badges">
          <span className={staff.isActive ? 'staff-status active' : 'staff-status inactive'}>{staff.isActive ? 'Active' : 'Deactivated'}</span>
          {staff.role === 'pharmacist' && <span className={`staff-status ${staff.credentialStatus === 'verified' ? 'active' : 'inactive'}`}>{staff.credentialStatus.replace('_', ' ')}</span>}
        </div>
      </header>
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      {message && <p className="success-message" role="status">{message}</p>}
      <details className="staff-card-details">
        <summary>Edit account &amp; permissions</summary>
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
      </details>
    </article>
  )
}

const DEVELOPMENT_PREVIEW_TOKEN = 'local-only-screen-preview'

function developmentPreviewDate(minutesAgo = 0) {
  return new Date(Date.UTC(2026, 11, 4, 9, 0) - minutesAgo * 60_000).toISOString()
}

const DEVELOPMENT_PREVIEW_STAFF: PharmacyStaffRecord[] = [
  {
    id: 9201,
    fullName: 'Malar Krishnan',
    email: 'malar.cashier@example.test',
    phone: '+91 90000 10010',
    role: 'cashier',
    isActive: true,
    pharmacistRegistrationNumber: null,
    credentialStatus: 'not_required',
    credentialVerifiedAt: null,
    credentialVerificationNote: null,
    createdAt: developmentPreviewDate(4_320),
    updatedAt: developmentPreviewDate(4_320),
  },
  {
    id: 9202,
    fullName: 'Rajesh Kumar',
    email: 'rajesh.inventory@example.test',
    phone: '+91 90000 10020',
    role: 'inventory',
    isActive: true,
    pharmacistRegistrationNumber: null,
    credentialStatus: 'not_required',
    credentialVerifiedAt: null,
    credentialVerificationNote: null,
    createdAt: developmentPreviewDate(2_880),
    updatedAt: developmentPreviewDate(2_880),
  },
  {
    id: 9203,
    fullName: 'Dr. Ananya Shah',
    email: 'ananya.pharmacist@example.test',
    phone: '+91 90000 10030',
    role: 'pharmacist',
    isActive: true,
    pharmacistRegistrationNumber: 'TN-PH-45821',
    credentialStatus: 'verified',
    credentialVerifiedAt: developmentPreviewDate(1_440),
    credentialVerificationNote: 'Sample credential record checked against the state register.',
    createdAt: developmentPreviewDate(5_760),
    updatedAt: developmentPreviewDate(1_440),
  },
  {
    id: 9204,
    fullName: 'Naveen R',
    email: 'naveen.pharmacist@example.test',
    phone: null,
    role: 'pharmacist',
    isActive: false,
    pharmacistRegistrationNumber: 'TN-PH-77204',
    credentialStatus: 'pending',
    credentialVerifiedAt: null,
    credentialVerificationNote: null,
    createdAt: developmentPreviewDate(10_080),
    updatedAt: developmentPreviewDate(5_040),
  },
]

const DEVELOPMENT_PREVIEW_ENQUIRIES: MedicineEnquiry[] = [
  {
    id: 4201,
    status: 'open',
    createdAt: developmentPreviewDate(18),
    updatedAt: developmentPreviewDate(8),
    pharmacyName: 'Greenleaf Community Pharmacy',
    pharmacyApprovalStatus: 'approved',
    messages: [
      { id: 8101, body: 'Hello, is the 100 ml bottle of Calamine Lotion available today?', senderRole: 'customer', senderName: 'Isha Menon', createdAt: developmentPreviewDate(18), attachments: [] },
      { id: 8102, body: 'Please confirm whether you can keep one aside for pickup.', senderRole: 'customer', senderName: 'Isha Menon', createdAt: developmentPreviewDate(8), attachments: [] },
    ],
  },
  {
    id: 4200,
    status: 'answered',
    createdAt: developmentPreviewDate(76),
    updatedAt: developmentPreviewDate(43),
    pharmacyName: 'Greenleaf Community Pharmacy',
    pharmacyApprovalStatus: 'approved',
    messages: [
      { id: 8097, body: 'Do you stock the 10 mg Cetirizine tablets?', senderRole: 'customer', senderName: 'Vikram S', createdAt: developmentPreviewDate(76), attachments: [] },
      { id: 8098, body: 'Yes, we have the 10-tablet pack available. Please check the label and consult your clinician if you have questions about use.', senderRole: 'pharmacy_owner', senderName: 'Greenleaf Community Pharmacy', createdAt: developmentPreviewDate(43), attachments: [] },
    ],
  },
  {
    id: 4196,
    status: 'open',
    createdAt: developmentPreviewDate(164),
    updatedAt: developmentPreviewDate(164),
    pharmacyName: 'Greenleaf Community Pharmacy',
    pharmacyApprovalStatus: 'approved',
    messages: [
      { id: 8089, body: 'Could you tell me your opening hours this evening?', senderRole: 'customer', senderName: 'Meera P', createdAt: developmentPreviewDate(164), attachments: [] },
    ],
  },
  {
    id: 4191,
    status: 'answered',
    createdAt: developmentPreviewDate(340),
    updatedAt: developmentPreviewDate(292),
    pharmacyName: 'Greenleaf Community Pharmacy',
    pharmacyApprovalStatus: 'approved',
    messages: [
      { id: 8074, body: 'Is the sugar-free cough syrup in stock?', senderRole: 'customer', senderName: 'Arun K', createdAt: developmentPreviewDate(340), attachments: [] },
      { id: 8075, body: 'We have a sugar-free option in stock. Please review its ingredients and follow the package directions.', senderRole: 'pharmacy_owner', senderName: 'Greenleaf Community Pharmacy', createdAt: developmentPreviewDate(292), attachments: [] },
    ],
  },
]

const DEVELOPMENT_PREVIEW_INVENTORY: InventoryRecord[] = [
  {
    id: 9301,
    pharmacyId: 9200,
    pharmacyName: 'Greenleaf Community Pharmacy',
    name: 'Vitamin C 500 mg',
    brandName: 'CeeBright',
    strength: '500 mg',
    dosageForm: 'Tablet',
    packQuantity: 10,
    packUnit: 'tablets',
    category: 'Vitamins',
    pack: '10 tablets',
    price: 85,
    mrp: null,
    stock: 18,
    availableQuantity: 18,
    reorderLevel: 30,
    expiry: '2027-10-31',
    sku: 'GL-VITC-500',
    genericName: 'Ascorbic acid',
    composition: null,
    barcode: null,
    manufacturer: 'Sample Healthcare Ltd.',
    batchNumber: 'GL-C-2611',
    gstRate: 5,
    hsnCode: '300450',
    prescriptionRequired: false,
    description: 'Vitamin C tablets, 10-tablet pack.',
    imageUrl: null,
    available: true,
  },
  {
    id: 9302,
    pharmacyId: 9200,
    pharmacyName: 'Greenleaf Community Pharmacy',
    name: 'Oral Rehydration Salts',
    brandName: 'HydraCare',
    strength: null,
    dosageForm: 'Powder',
    packQuantity: 1,
    packUnit: 'sachet',
    category: 'ORS',
    pack: '1 sachet',
    price: 22,
    mrp: null,
    stock: 12,
    availableQuantity: 12,
    reorderLevel: 24,
    expiry: '2027-06-30',
    sku: 'GL-ORS-001',
    genericName: 'Oral rehydration salts',
    composition: null,
    barcode: null,
    manufacturer: 'Sample Healthcare Ltd.',
    batchNumber: 'GL-ORS-2610',
    gstRate: 5,
    hsnCode: '300490',
    prescriptionRequired: false,
    description: 'Single-use oral rehydration sachet.',
    imageUrl: null,
    available: true,
  },
]

const DEVELOPMENT_PREVIEW_PURCHASE_ORDERS: PurchaseOrderRecord[] = [
  {
    id: 9601,
    orderNumber: 'PO-GL-2026-0148',
    status: 'submitted',
    approvalStatus: 'pending',
    supplierId: 9201,
    supplierName: 'Sample Medical Supply',
    supplierPhone: '+91 00000 92001',
    supplierEmail: 'orders@sample-medical.example',
    createdAt: developmentPreviewDate(1_440),
    submittedAt: developmentPreviewDate(1_420),
    approvedAt: null,
    rejectionReason: null,
    lines: [{
      id: 96011,
      medicineId: 9301,
      medicineName: 'Vitamin C 500 mg',
      orderedQuantity: 48,
      receivedQuantity: 0,
      remainingQuantity: 48,
      quotedUnitCost: 12.5,
    }],
    receipts: [],
  },
]

const DEVELOPMENT_PREVIEW_INVOICES: OwnerInvoice[] = [
  {
    id: 9701,
    orderId: 8701,
    orderNumber: 'POS-2026-0042',
    channel: 'POS',
    paymentStatus: 'paid',
    invoiceNumber: 'INV-GL-2026-0112',
    currency: 'INR',
    subtotal: 1860,
    discountAmount: 90,
    discountCode: 'WELLNESS5',
    taxAmount: 88.5,
    deliveryFee: 0,
    total: 1858.5,
    issuedAt: developmentPreviewDate(28),
    customerName: 'Ananya Rao',
  },
  {
    id: 9702,
    orderId: 8702,
    orderNumber: 'PH-ONLINE-2026-0186',
    channel: 'ONLINE',
    paymentStatus: 'pending',
    invoiceNumber: 'INV-GL-2026-0111',
    currency: 'INR',
    subtotal: 540,
    discountAmount: 0,
    discountCode: null,
    taxAmount: 27,
    deliveryFee: 49,
    total: 616,
    issuedAt: developmentPreviewDate(95),
    customerName: 'Vikram Suresh',
  },
  {
    id: 9703,
    orderId: 8703,
    orderNumber: 'POS-2026-0041',
    channel: 'POS',
    paymentStatus: 'paid',
    invoiceNumber: 'INV-GL-2026-0110',
    currency: 'INR',
    subtotal: 420,
    discountAmount: 0,
    discountCode: null,
    taxAmount: 21,
    deliveryFee: 0,
    total: 441,
    issuedAt: developmentPreviewDate(1_480),
    customerName: null,
  },
]

const DEVELOPMENT_PREVIEW_INVOICE_DETAILS: Record<number, OwnerInvoiceDetails> = {
  9701: {
    ...DEVELOPMENT_PREVIEW_INVOICES[0],
    taxBreakdown: [{ rate: 5, taxableAmount: 1770, taxAmount: 88.5 }],
    items: [{
      medicineId: 9301,
      name: 'Vitamin C 500 mg',
      sku: 'GL-VITC-500',
      hsnCode: '300450',
      quantity: 24,
      quantityUnit: 'packs',
      packQuantity: 10,
      packUnit: 'tablets',
      baseUnitQuantity: 240,
      unitPrice: 77.5,
      discountAmount: 90,
      taxableAmount: 1770,
      gstRate: 5,
      taxAmount: 88.5,
      lineTotal: 1858.5,
    }],
    pharmacy: {
      name: 'Greenleaf Community Pharmacy',
      legalName: 'Greenleaf Community Pharmacy',
      address: '14 Sample Market Road',
      city: 'Chennai',
      state: 'Tamil Nadu',
      postalCode: '600017',
      phone: '+91 90000 10001',
      gstin: null,
    },
    customer: { name: 'Ananya Rao', phone: '+91 90000 20001', email: 'ananya@example.test', address: 'Pickup at pharmacy', fulfillmentMethod: 'pickup' },
  },
}

function developmentPreviewInvoiceDetail(invoice: OwnerInvoice): OwnerInvoiceDetails {
  const medicine = DEVELOPMENT_PREVIEW_INVENTORY.find((item) =>
    item.id === (invoice.id === 9702 ? 9302 : 9301),
  ) ?? DEVELOPMENT_PREVIEW_INVENTORY[0]
  const taxableAmount = invoice.subtotal - invoice.discountAmount
  return {
    ...invoice,
    taxBreakdown: [{ rate: 5, taxableAmount, taxAmount: invoice.taxAmount }],
    items: [{
      medicineId: medicine.id,
      name: medicine.name,
      sku: medicine.sku,
      hsnCode: medicine.hsnCode,
      quantity: 1,
      quantityUnit: medicine.packUnit ?? 'unit',
      packQuantity: medicine.packQuantity,
      packUnit: medicine.packUnit,
      baseUnitQuantity: medicine.packQuantity,
      unitPrice: invoice.subtotal,
      discountAmount: invoice.discountAmount,
      taxableAmount,
      gstRate: 5,
      taxAmount: invoice.taxAmount,
      lineTotal: taxableAmount + invoice.taxAmount,
    }],
    pharmacy: {
      name: 'Greenleaf Community Pharmacy',
      legalName: 'Greenleaf Community Pharmacy',
      address: '14 Sample Market Road',
      city: 'Chennai',
      state: 'Tamil Nadu',
      postalCode: '600017',
      phone: '+91 90000 10001',
      gstin: null,
    },
    customer: {
      name: invoice.customerName,
      phone: invoice.customerName ? '+91 90000 20002' : null,
      email: invoice.customerName ? 'customer@example.test' : null,
      address: invoice.channel === 'POS' ? 'Point-of-sale transaction' : 'Delivery address withheld in preview',
      fulfillmentMethod: invoice.channel === 'POS' ? 'pos' : 'delivery',
    },
  }
}

function developmentPreviewResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function developmentEnquirySummary(enquiry: MedicineEnquiry): MedicineEnquirySummary {
  const firstMessage = enquiry.messages[0]
  const lastMessage = enquiry.messages.at(-1)
  return {
    id: enquiry.id,
    status: enquiry.status,
    createdAt: enquiry.createdAt,
    updatedAt: enquiry.updatedAt,
    pharmacyName: enquiry.pharmacyName,
    question: firstMessage?.body ?? null,
    lastMessage: lastMessage?.body ?? null,
    lastSenderRole: lastMessage?.senderRole ?? null,
    messageCount: enquiry.messages.length,
  }
}

function DevelopmentScreenPreview() {
  const { screen } = useParams()
  const [searchParams] = useSearchParams()
  const [staff, setStaff] = useState<PharmacyStaffRecord[]>(() => DEVELOPMENT_PREVIEW_STAFF.map((member) => ({ ...member })))
  const [enquiries, setEnquiries] = useState<MedicineEnquiry[]>(() => DEVELOPMENT_PREVIEW_ENQUIRIES.map((item) => ({
    ...item,
    messages: item.messages.map((message) => ({ ...message, attachments: [] })),
  })))
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrderRecord[]>(() => DEVELOPMENT_PREVIEW_PURCHASE_ORDERS.map((order) => ({
    ...order,
    lines: order.lines.map((line) => ({ ...line })),
    receipts: order.receipts.map((receipt) => ({ ...receipt, lines: receipt.lines.map((line) => ({ ...line })) })),
  })))
  const staffRef = useRef(staff)
  const enquiriesRef = useRef(enquiries)
  const purchaseOrdersRef = useRef(purchaseOrders)
  const enquiryId = screen === 'o21' ? searchParams.get('enquiryId') ?? undefined : undefined
  const deliveredOrderPreview: Pick<CustomerOrder, 'orderNumber' | 'fulfillmentMethod' | 'events' | 'paymentStatus' | 'paymentMethod'> = {
    orderNumber: 'PP-1042',
    fulfillmentMethod: 'delivery',
    events: [{
      status: 'delivered',
      createdAt: developmentPreviewDate(),
      actorRole: 'pharmacy_owner',
      actorName: 'Authorized pharmacy staff',
      note: null,
    }],
    paymentStatus: 'pending',
    paymentMethod: 'Cash on Delivery',
  }

  const previewApiFetch = useCallback(async (path: string, token: string, init: RequestInit = {}) => {
    if (token !== DEVELOPMENT_PREVIEW_TOKEN) {
      return developmentPreviewResponse({ error: 'Preview API rejected an unexpected token.' }, 401)
    }

    const method = (init.method ?? 'GET').toUpperCase()
    const body = typeof init.body === 'string' ? JSON.parse(init.body) as Record<string, unknown> : {}

    if (path === '/api/owner/suppliers' && method === 'GET') {
      return developmentPreviewResponse(DEMO_SUPPLIERS.filter((supplier) => supplier.isActive))
    }

    if (path === '/api/medicines' && method === 'GET') {
      return developmentPreviewResponse(DEVELOPMENT_PREVIEW_INVENTORY.map((medicine) => ({ ...medicine })))
    }

    if (path === '/api/owner/purchase-orders' && method === 'GET') {
      return developmentPreviewResponse(purchaseOrdersRef.current.map((order) => ({ ...order })))
    }

    if (path === '/api/owner/purchase-orders' && method === 'POST') {
      const supplierId = Number(body.supplierId)
      const supplier = DEMO_SUPPLIERS.find((item) => item.id === supplierId && item.isActive)
      const submittedLines = Array.isArray(body.lines)
        ? body.lines.filter((line): line is Record<string, unknown> => typeof line === 'object' && line !== null)
        : []
      const resolvedLines = submittedLines.map((line, index) => {
        const medicineId = Number(line.medicineId)
        const medicine = DEVELOPMENT_PREVIEW_INVENTORY.find((item) => item.id === medicineId && item.available)
        return medicine ? {
          id: 96100 + index,
          medicineId: medicine.id,
          medicineName: medicine.name,
          orderedQuantity: Number(line.orderedQuantity),
          receivedQuantity: 0,
          remainingQuantity: Number(line.orderedQuantity),
          quotedUnitCost: Number(line.quotedUnitCost),
        } satisfies PurchaseOrderLine : null
      })
      if (!supplier || resolvedLines.length === 0 || resolvedLines.some((line) => line === null)) {
        return developmentPreviewResponse({ error: 'Choose a sample supplier and at least one valid medicine.' }, 400)
      }
      const now = developmentPreviewDate()
      const id = Math.max(9600, ...purchaseOrdersRef.current.map(({ id: orderId }) => orderId)) + 1
      const order: PurchaseOrderRecord = {
        id,
        orderNumber: `PO-GL-2026-${String(id).slice(-4)}`,
        status: 'draft',
        approvalStatus: 'not_submitted',
        supplierId: supplier.id,
        supplierName: supplier.name,
        supplierPhone: supplier.phone,
        supplierEmail: supplier.email,
        createdAt: now,
        submittedAt: null,
        approvedAt: null,
        rejectionReason: null,
        lines: resolvedLines.filter((line): line is PurchaseOrderLine => line !== null),
        receipts: [],
      }
      const nextOrders = [order, ...purchaseOrdersRef.current]
      purchaseOrdersRef.current = nextOrders
      setPurchaseOrders(nextOrders)
      return developmentPreviewResponse(order, 201)
    }

    const purchaseOrderActionMatch = path.match(/^\/api\/owner\/purchase-orders\/(\d+)(?:\/(submit|approve|reject|cancel|receive))?$/)
    if (purchaseOrderActionMatch && method !== 'GET') {
      const orderId = Number(purchaseOrderActionMatch[1])
      const action = purchaseOrderActionMatch[2]
      const existing = purchaseOrdersRef.current.find(({ id }) => id === orderId)
      if (!existing) return developmentPreviewResponse({ error: 'Preview purchase order was not found.' }, 404)
      if (action === 'receive') {
        return developmentPreviewResponse({ error: 'Receiving stock is unavailable in this read-only screen preview.' }, 400)
      }
      const now = developmentPreviewDate()
      const updated: PurchaseOrderRecord = action === 'submit'
        ? { ...existing, status: 'submitted', approvalStatus: 'pending', submittedAt: now }
        : action === 'approve'
          ? { ...existing, status: 'ordered', approvalStatus: 'approved', approvedAt: now }
          : action === 'reject'
            ? { ...existing, status: 'rejected', approvalStatus: 'rejected', rejectionReason: String(body.reason ?? 'Sample rejection') }
            : action === 'cancel'
              ? { ...existing, status: 'cancelled', approvalStatus: 'cancelled' }
              : existing
      const nextOrders = purchaseOrdersRef.current.map((order) => order.id === orderId ? updated : order)
      purchaseOrdersRef.current = nextOrders
      setPurchaseOrders(nextOrders)
      return developmentPreviewResponse(updated)
    }

    if (path === '/api/owner/invoices' && method === 'GET') {
      return developmentPreviewResponse(DEVELOPMENT_PREVIEW_INVOICES.map((invoice) => ({ ...invoice })))
    }

    const invoiceIdMatch = path.match(/^\/api\/owner\/invoices\/(\d+)$/)
    if (invoiceIdMatch && method === 'GET') {
      const invoiceId = Number(invoiceIdMatch[1])
      const invoiceDetails = DEVELOPMENT_PREVIEW_INVOICE_DETAILS[invoiceId]
        ?? DEVELOPMENT_PREVIEW_INVOICES.find(({ id }) => id === invoiceId)
      return invoiceDetails
        ? developmentPreviewResponse('taxBreakdown' in invoiceDetails
          ? invoiceDetails
          : developmentPreviewInvoiceDetail(invoiceDetails))
        : developmentPreviewResponse({ error: 'No expanded sample invoice is available for this record.' }, 404)
    }

    if (path === '/api/owner/staff' && method === 'GET') {
      return developmentPreviewResponse(staffRef.current.map((member) => ({ ...member })))
    }

    if (path === '/api/owner/staff' && method === 'POST') {
      const role: StaffRole = body.role === 'inventory' || body.role === 'pharmacist' ? body.role : 'cashier'
      const now = developmentPreviewDate()
      const member: PharmacyStaffRecord = {
        id: Math.max(9200, ...staffRef.current.map(({ id }) => id)) + 1,
        fullName: String(body.fullName ?? 'New team member'),
        email: String(body.email ?? 'new.staff@example.test'),
        phone: typeof body.phone === 'string' && body.phone ? body.phone : null,
        role,
        isActive: true,
        pharmacistRegistrationNumber: role === 'pharmacist' && typeof body.pharmacistRegistrationNumber === 'string'
          ? body.pharmacistRegistrationNumber
          : null,
        credentialStatus: role === 'pharmacist' ? 'pending' : 'not_required',
        credentialVerifiedAt: null,
        credentialVerificationNote: null,
        createdAt: now,
        updatedAt: now,
      }
      const nextStaff = [member, ...staffRef.current]
      staffRef.current = nextStaff
      setStaff(nextStaff)
      return developmentPreviewResponse(member, 201)
    }

    const staffIdMatch = path.match(/^\/api\/owner\/staff\/(\d+)$/)
    if (staffIdMatch && method === 'PATCH') {
      const staffId = Number(staffIdMatch[1])
      const existing = staffRef.current.find(({ id }) => id === staffId)
      if (!existing) return developmentPreviewResponse({ error: 'Preview staff account was not found.' }, 404)
      const role: StaffRole = body.role === 'inventory' || body.role === 'pharmacist'
        ? body.role
        : body.role === 'cashier' ? 'cashier' : existing.role
      const decision = body.credentialDecision
      const credentialStatus = decision === 'verified'
        ? 'verified'
        : decision === 'rejected'
          ? 'rejected'
          : role !== existing.role && role === 'pharmacist'
            ? 'pending'
            : role === 'pharmacist' ? existing.credentialStatus : 'not_required'
      const now = developmentPreviewDate()
      const updated: PharmacyStaffRecord = {
        ...existing,
        fullName: typeof body.fullName === 'string' ? body.fullName : existing.fullName,
        email: typeof body.email === 'string' ? body.email : existing.email,
        phone: body.phone === null ? null : typeof body.phone === 'string' ? body.phone : existing.phone,
        role,
        isActive: typeof body.isActive === 'boolean' ? body.isActive : existing.isActive,
        pharmacistRegistrationNumber: role === 'pharmacist'
          ? typeof body.pharmacistRegistrationNumber === 'string'
            ? body.pharmacistRegistrationNumber
            : existing.pharmacistRegistrationNumber
          : null,
        credentialStatus,
        credentialVerifiedAt: decision === 'verified'
          ? now
          : role !== existing.role || decision === 'rejected' ? null : existing.credentialVerifiedAt,
        credentialVerificationNote: typeof body.credentialVerificationNote === 'string'
          ? body.credentialVerificationNote
          : role !== existing.role ? null : existing.credentialVerificationNote,
        updatedAt: now,
      }
      const nextStaff = staffRef.current.map((member) => member.id === staffId ? updated : member)
      staffRef.current = nextStaff
      setStaff(nextStaff)
      return developmentPreviewResponse(updated)
    }

    if (path === '/api/owner/medicine-enquiries' && method === 'GET') {
      return developmentPreviewResponse(enquiriesRef.current.map(developmentEnquirySummary))
    }

    const enquiryIdMatch = path.match(/^\/api\/owner\/medicine-enquiries\/(\d+)$/)
    if (enquiryIdMatch && method === 'GET') {
      const item = enquiriesRef.current.find(({ id }) => id === Number(enquiryIdMatch[1]))
      return item
        ? developmentPreviewResponse({ ...item, messages: item.messages.map((message) => ({ ...message, attachments: [] })) })
        : developmentPreviewResponse({ error: 'Preview enquiry was not found.' }, 404)
    }

    const replyMatch = path.match(/^\/api\/owner\/medicine-enquiries\/(\d+)\/messages$/)
    if (replyMatch && method === 'POST') {
      const enquiryRecordId = Number(replyMatch[1])
      const existing = enquiriesRef.current.find(({ id }) => id === enquiryRecordId)
      const message = typeof body.message === 'string' ? body.message.trim() : ''
      if (!existing) return developmentPreviewResponse({ error: 'Preview enquiry was not found.' }, 404)
      if (!message || message.length > 2000) return developmentPreviewResponse({ error: 'Enter a reply of 1 to 2000 characters.' }, 400)
      const now = developmentPreviewDate()
      const replyMessage: MedicineEnquiryMessage = {
        id: Math.max(0, ...existing.messages.map(({ id }) => id)) + 1,
        body: message,
        senderRole: 'pharmacy_owner',
        senderName: 'Greenleaf Community Pharmacy',
        createdAt: now,
        attachments: [],
      }
      const updated: MedicineEnquiry = {
        ...existing,
        status: 'answered',
        updatedAt: now,
        messages: [...existing.messages, replyMessage],
      }
      const nextEnquiries = enquiriesRef.current.map((item) => item.id === enquiryRecordId ? updated : item)
      enquiriesRef.current = nextEnquiries
      setEnquiries(nextEnquiries)
      return developmentPreviewResponse(replyMessage, 201)
    }

    return developmentPreviewResponse({ error: `No development preview handler for ${method} ${path}.` }, 404)
  }, [])

  if (/^a0[1-5]$/.test(screen ?? '')) return <AdminDevelopmentPreview screen={screen as 'a01' | 'a02' | 'a03' | 'a04' | 'a05'} />
  if (!['o20', 'o21', 'o27', 'o28', 'o29', 'o33'].includes(screen ?? '')) return <Navigate to="/__preview/o20" replace />
  if (screen === 'o27' && searchParams.get('view') !== 'form') return <Navigate to="/__preview/o27?view=form" replace />
  if (screen === 'o29' && searchParams.get('view') !== 'new') return <Navigate to="/__preview/o29?view=new" replace />

  const isStaffScreen = screen === 'o20' || screen === 'o29'
  const isAddingStaff = screen === 'o29' || (screen === 'o20' && searchParams.get('view') === 'new')
  const title = screen === 'o33'
    ? 'Delivery completed'
    : screen === 'o27'
      ? 'Create purchase order'
      : screen === 'o28'
        ? 'Invoices'
        : isAddingStaff
          ? 'Add staff member'
          : isStaffScreen ? 'Staff & permissions' : enquiryId ? 'Customer enquiry' : 'Medicine enquiries'
  const pagePath = screen === 'o20' ? '/__preview/o20' : screen === 'o29' ? '/__preview/o29' : screen === 'o27' ? '/__preview/o27' : screen === 'o28' ? '/__preview/o28' : screen === 'o33' ? '/__preview/o33' : '/__preview/o21'

  return (
    <div className="app-shell owner-app-shell dev-screen-preview">
      <div className="app-frame owner-app-frame">
        <main className="screen dashboard-screen">
          <div className="dashboard-shell">
            <aside className="sidebar">
              <div className="brand-block">
                <div className="brand-mark">P+</div>
                <div><span className="brand-label">Pharma Plus</span><strong>Greenleaf Community Pharmacy</strong></div>
              </div>
              <nav className="sidebar-nav" aria-label="Development preview screens">
                <NavLink end to="/__preview/o20" className={({ isActive }) => isActive ? 'sidebar-item active' : 'sidebar-item'}>
                  <Users className="icon" aria-hidden="true" /><span>O20 Staff &amp; permissions</span>
                </NavLink>
                <NavLink to="/__preview/o21" className={({ isActive }) => isActive ? 'sidebar-item active' : 'sidebar-item'}>
                  <MessageCircle className="icon" aria-hidden="true" /><span>O21 Customer enquiries</span>
                </NavLink>
                <NavLink to="/__preview/o27" className={({ isActive }) => isActive ? 'sidebar-item active' : 'sidebar-item'}>
                  <Package className="icon" aria-hidden="true" /><span>O27 Purchase order</span>
                </NavLink>
                <NavLink to="/__preview/o28" className={({ isActive }) => isActive ? 'sidebar-item active' : 'sidebar-item'}>
                  <ClipboardList className="icon" aria-hidden="true" /><span>O28 Invoices</span>
                </NavLink>
                <NavLink to="/__preview/o29" className={({ isActive }) => isActive ? 'sidebar-item active' : 'sidebar-item'}>
                  <Users className="icon" aria-hidden="true" /><span>O29 Add staff</span>
                </NavLink>
                <NavLink to="/__preview/o33" className={({ isActive }) => isActive ? 'sidebar-item active' : 'sidebar-item'}>
                  <Check className="icon" aria-hidden="true" /><span>O33 Delivery completed</span>
                </NavLink>
              </nav>
            </aside>
            <div className="dashboard-main">
              <header className="dashboard-header">
                <div><h2>{title}</h2><small>Development preview · sample data only</small></div>
                <span className="dev-preview-badge">Local preview · no account or backend</span>
              </header>
              <div className="dashboard-route-content">
                {screen === 'o33'
                  ? <OwnerOrderDeliveredScreen order={deliveredOrderPreview} previewMode />
                  : screen === 'o27'
                  ? <PharmacyPurchaseOrdersScreen token={DEVELOPMENT_PREVIEW_TOKEN} canApprove apiFetch={previewApiFetch} previewMode />
                  : screen === 'o28'
                    ? <PharmacyFinanceScreen token={DEVELOPMENT_PREVIEW_TOKEN} view="invoices" apiFetch={previewApiFetch} />
                    : isStaffScreen
                      ? <StaffManagementScreen token={DEVELOPMENT_PREVIEW_TOKEN} apiFetch={previewApiFetch} basePath={pagePath} previewMode={screen === 'o29'} />
                      : <PharmacyMedicineEnquiriesScreen
                      token={DEVELOPMENT_PREVIEW_TOKEN}
                      enquiryId={enquiryId}
                      apiFetch={previewApiFetch}
                      basePath={pagePath}
                      previewMode
                    />}
              </div>
            </div>
          </div>
          <nav className="owner-mobile-nav dev-preview-mobile-nav" aria-label="Development preview screens">
            <NavLink end to="/__preview/o20" className={({ isActive }) => isActive ? 'owner-mobile-nav-item active' : 'owner-mobile-nav-item'}>
              <span className="owner-mobile-nav-icon"><Users className="icon" /></span><span className="nav-label">O20 Staff</span>
            </NavLink>
            <NavLink to="/__preview/o21" className={({ isActive }) => isActive ? 'owner-mobile-nav-item active' : 'owner-mobile-nav-item'}>
              <span className="owner-mobile-nav-icon"><MessageCircle className="icon" /></span><span className="nav-label">O21 Enquiries</span>
            </NavLink>
            <NavLink to="/__preview/o27" className={({ isActive }) => isActive ? 'owner-mobile-nav-item active' : 'owner-mobile-nav-item'}>
              <span className="owner-mobile-nav-icon"><Package className="icon" /></span><span className="nav-label">O27 Purchase</span>
            </NavLink>
            <NavLink to="/__preview/o28" className={({ isActive }) => isActive ? 'owner-mobile-nav-item active' : 'owner-mobile-nav-item'}>
              <span className="owner-mobile-nav-icon"><ClipboardList className="icon" /></span><span className="nav-label">O28 Invoices</span>
            </NavLink>
            <NavLink to="/__preview/o29" className={({ isActive }) => isActive ? 'owner-mobile-nav-item active' : 'owner-mobile-nav-item'}>
              <span className="owner-mobile-nav-icon"><Users className="icon" /></span><span className="nav-label">O29 Staff</span>
            </NavLink>
            <NavLink to="/__preview/o33" className={({ isActive }) => isActive ? 'owner-mobile-nav-item active' : 'owner-mobile-nav-item'}>
              <span className="owner-mobile-nav-icon"><Check className="icon" /></span><span className="nav-label">O33 Delivered</span>
            </NavLink>
          </nav>
        </main>
      </div>
    </div>
  )
}

type AdminOverview = {
  accounts: Record<string, number>
  pharmacies: number
  pharmacyStatuses: Record<string, number>
  reviewQueueCount: number
  incompleteVerificationCount: number
  deliveredOrders: number
  deliveredOrderValue: number
  lowStock: Array<{ id: number; name: string; stock: number; reorderLevel: number; pharmacyName: string }>
  recentOrders: Array<{ id: number; orderNumber: string; status: string; total: number; pharmacyName: string; createdAt: string }>
  evidenceApprovalAvailable: boolean
  evidenceApprovalBlocker: string | null
}
type AdminPharmacy = {
  id: number
  name: string
  email: string | null
  phone: string | null
  address: string | null
  city: string | null
  state: string | null
  approvalStatus: string
  rejectionReason: string | null
  registrationNumber: string | null
  licenseNumber: string | null
  licenseExpiryDate: string | null
  authorizedPharmacistName: string | null
  authorizedPharmacistRegistration: string | null
  evidenceMimeType: string | null
  evidenceFileSize: number | null
  evidenceScanStatus: string | null
  evidenceScannedAt: string | null
  verificationSubmitted: boolean
  evidenceAvailable: boolean
  approvalEligible: boolean
  approvalBlocker: string | null
  submittedAt: string | null
}
function adminPharmacyStatusLabel(pharmacy: AdminPharmacy) {
  return pharmacy.approvalStatus === 'pending' && !pharmacy.verificationSubmitted
    ? 'Verification not submitted'
    : pharmacy.approvalStatus
}
function adminPharmacyStatusClass(pharmacy: AdminPharmacy) {
  return pharmacy.approvalStatus === 'pending' && !pharmacy.verificationSubmitted
    ? 'incomplete'
    : pharmacy.approvalStatus
}
type AdminAuditEvent = {
  id: number
  action: string
  entityType: string
  pharmacyId: number | null
  pharmacyName: string | null
  actorName: string
  createdAt: string
}
type AdminSubscription = {
  pharmacyId: number
  pharmacyName: string
  email: string | null
  city: string | null
  state: string | null
  approvalStatus: string
  validUntil: string | null
  active: boolean
  paymentRequestId: number | null
  paymentRequestStatus: 'pending' | 'approved' | 'rejected' | null
  paymentRequestedAt: string | null
  paymentResolutionNote: string | null
  hasPaymentProof: boolean
}
type AdminSubscriptionDetails = {
  pharmacy: {
    id: number
    name: string
    email: string | null
    phone: string | null
    address: string | null
    city: string | null
    state: string | null
    postalCode: string | null
    gstin: string | null
    drugLicenseNumber: string | null
    approvalStatus: string
    createdAt: string
    ownerName: string | null
    ownerEmail: string | null
    ownerPhone: string | null
    registrationNumber: string | null
    licenseNumber: string | null
    licenseExpiryDate: string | null
  }
  products: { totalProducts: number; listedProducts: number }
  revenue: { today: number; week: number; month: number; paidOrdersLast30Days: number }
  topProducts: Array<{ name: string; unitsSold: number; orders: number }>
  revenueDefinition: string
}
function formatAdminCurrency(value: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(value)
}

function AdminSubscriptionPaymentProof({
  pharmacyId,
  paymentRequestId,
  token,
}: {
  pharmacyId: number
  paymentRequestId: number
  token: string
}) {
  const [expanded, setExpanded] = useState(false)
  const [imageUrl, setImageUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => () => {
    if (imageUrl) URL.revokeObjectURL(imageUrl)
  }, [imageUrl])

  const toggleProof = async () => {
    if (expanded) {
      setExpanded(false)
      return
    }
    setExpanded(true)
    if (imageUrl) return
    setLoading(true)
    setError('')
    try {
      const response = await authenticatedApiFetch(
        `/api/admin/subscriptions/${pharmacyId}/payment-requests/${paymentRequestId}/proof`,
        token,
      )
      if (!response.ok) {
        const result = await response.json() as { error?: string }
        throw new Error(result.error || 'Could not load the payment screenshot.')
      }
      setImageUrl(URL.createObjectURL(await response.blob()))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not load the payment screenshot.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="admin-subscription-proof">
      <button type="button" className="admin-subscription-proof-toggle" aria-expanded={expanded} disabled={loading} onClick={() => void toggleProof()}>
        {loading ? 'Loading screenshot…' : expanded ? 'Hide payment screenshot' : 'View payment screenshot'}
      </button>
      {expanded && loading && <p className="admin-subscription-proof-message" role="status">Loading payment screenshot…</p>}
      {expanded && error && <p className="admin-subscription-proof-error" role="alert">{error}</p>}
      {expanded && imageUrl && <img className="admin-subscription-proof-image" src={imageUrl} alt="Pharmacy subscription payment screenshot" />}
    </div>
  )
}

type AdminScreen = 'overview' | 'queue' | 'review' | 'directory' | 'audit' | 'catalogue' | 'subscription'

function AdminPage({ session, onSignOut }: { session: AccountSession; onSignOut: () => void }) {
  const [screen, setScreen] = useState<AdminScreen>('overview')
  const [subscriptionFilter, setSubscriptionFilter] = useState<'active' | 'pending' | 'paused'>('active')
  const [overview, setOverview] = useState<AdminOverview | null>(null)
  const [pharmacies, setPharmacies] = useState<AdminPharmacy[]>([])
  const [selectedPharmacy, setSelectedPharmacy] = useState<AdminPharmacy | null>(null)
  const [selectedPharmacyId, setSelectedPharmacyId] = useState<number | null>(null)
  const [auditEvents, setAuditEvents] = useState<AdminAuditEvent[]>([])
  const [subscriptions, setSubscriptions] = useState<AdminSubscription[]>([])
  const [viewingSubscription, setViewingSubscription] = useState<AdminSubscription | null>(null)
  const [subscriptionDetails, setSubscriptionDetails] = useState<AdminSubscriptionDetails | null>(null)
  const [subscriptionDetailsLoading, setSubscriptionDetailsLoading] = useState(false)
  const [subscriptionDetailsError, setSubscriptionDetailsError] = useState('')
  const [subscriptionQrAvailable, setSubscriptionQrAvailable] = useState(false)
  const [subscriptionQrDataUrl, setSubscriptionQrDataUrl] = useState('')
  const [subscriptionQrFile, setSubscriptionQrFile] = useState<File | null>(null)
  const [subscriptionGrantReasons, setSubscriptionGrantReasons] = useState<Record<number, string>>({})
  const [subscriptionRejectionReasons, setSubscriptionRejectionReasons] = useState<Record<number, string>>({})
  const [auditType, setAuditType] = useState<'all' | 'reviews' | 'access'>('all')
  const [queueStatus, setQueueStatus] = useState('pending')
  const [directoryStatus, setDirectoryStatus] = useState('all')
  const [directorySearch, setDirectorySearch] = useState('')
  const [decisionReason, setDecisionReason] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const refreshOverview = useCallback(async () => {
    const response = await authenticatedApiFetch('/api/admin/overview', session.token)
    const result = await response.json() as AdminOverview & { error?: string }
    if (!response.ok) throw new Error(result.error || 'Could not load the admin overview.')
    setOverview(result)
  }, [session.token])
  const loadPharmacies = useCallback(async (status: string, search = '') => {
    const query = new URLSearchParams({ status, ...(search ? { search } : {}) })
    const response = await authenticatedApiFetch(`/api/admin/pharmacies?${query}`, session.token)
    const result = await response.json() as { items?: AdminPharmacy[]; error?: string }
    if (!response.ok) throw new Error(result.error || 'Could not load pharmacy records.')
    setPharmacies(result.items ?? [])
  }, [session.token])
  const loadSelectedPharmacy = useCallback(async (id: number) => {
    const response = await authenticatedApiFetch(`/api/admin/pharmacies/${id}`, session.token)
    const result = await response.json() as AdminPharmacy & { error?: string }
    if (!response.ok) throw new Error(result.error || 'Could not load the selected pharmacy.')
    setSelectedPharmacy(result)
  }, [session.token])
  const loadAudit = useCallback(async (type: 'all' | 'reviews' | 'access') => {
    const response = await authenticatedApiFetch(`/api/admin/audit?type=${type}&limit=50`, session.token)
    const result = await response.json() as { events?: AdminAuditEvent[]; error?: string }
    if (!response.ok) throw new Error(result.error || 'Could not load the audit history.')
    setAuditEvents(result.events ?? [])
  }, [session.token])
  const loadSubscriptions = useCallback(async () => {
    const response = await authenticatedApiFetch('/api/admin/subscriptions', session.token)
    const result = await response.json() as { items?: AdminSubscription[]; qrAvailable?: boolean; error?: string }
    if (!response.ok) throw new Error(result.error || 'Could not load pharmacy subscriptions.')
    setSubscriptions(result.items ?? [])
    setSubscriptionQrAvailable(result.qrAvailable ?? false)
  }, [session.token])
  const loadSubscriptionQr = useCallback(async () => {
    const response = await authenticatedApiFetch('/api/admin/subscriptions/qr', session.token)
    if (response.status === 404) {
      setSubscriptionQrDataUrl('')
      return
    }
    const result = await response.json() as { dataUrl?: string; error?: string }
    if (!response.ok) throw new Error(result.error || 'Could not load the subscription QR.')
    setSubscriptionQrDataUrl(result.dataUrl ?? '')
  }, [session.token])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      setError('')
      try {
        if (screen === 'overview') await refreshOverview()
        if (screen === 'queue') await loadPharmacies(queueStatus)
        if (screen === 'directory') await loadPharmacies(directoryStatus, directorySearch)
        if (screen === 'review' && selectedPharmacyId) await loadSelectedPharmacy(selectedPharmacyId)
        if (screen === 'audit') await loadAudit(auditType)
        if (screen === 'subscription') await Promise.all([loadSubscriptions(), loadSubscriptionQr()])
      } catch (reason) {
        if (!cancelled) setError(reason instanceof Error ? reason.message : 'Could not load administration data.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [screen, queueStatus, directoryStatus, directorySearch, selectedPharmacyId, auditType, session.token, refreshOverview, loadPharmacies, loadSelectedPharmacy, loadAudit, loadSubscriptions, loadSubscriptionQr])

  const openReview = (id: number) => {
    setSelectedPharmacyId(id)
    setSelectedPharmacy(null)
    setScreen('review')
    setMessage('')
  }
  const downloadEvidence = async () => {
    if (!selectedPharmacy) return
    setError('')
    try {
      const response = await authenticatedApiFetch(`/api/admin/pharmacies/${selectedPharmacy.id}/evidence`, session.token)
      if (!response.ok) {
        const result = await response.json() as { error?: string }
        throw new Error(result.error || 'Secure evidence could not be opened.')
      }
      const objectUrl = URL.createObjectURL(await response.blob())
      const link = document.createElement('a')
      link.href = objectUrl
      link.download = `pharmacy-${selectedPharmacy.id}-verification`
      link.click()
      URL.revokeObjectURL(objectUrl)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Secure evidence could not be opened.')
    }
  }
  const decide = async (decision: 'approved' | 'rejected' | 'revoked') => {
    if (!selectedPharmacy) return
    if (decision !== 'approved' && decisionReason.trim().length < 3) {
      setError('Enter a decision reason of at least 3 characters.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const response = await authenticatedApiFetch(`/api/admin/pharmacies/${selectedPharmacy.id}/decision`, session.token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision, ...(decision === 'approved' ? {} : { reason: decisionReason.trim() }) }),
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'The pharmacy decision was not recorded.')
      setMessage(`Decision recorded: ${decision}.`)
      setDecisionReason('')
      setSelectedPharmacyId(null)
      setSelectedPharmacy(null)
      setScreen('queue')
      await refreshOverview()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The pharmacy decision was not recorded.')
    } finally {
      setSaving(false)
    }
  }

  const uploadSubscriptionQr = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!subscriptionQrFile) {
      setError('Choose a payment QR image to upload.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const body = new FormData()
      body.append('file', subscriptionQrFile)
      const response = await authenticatedApiFetch('/api/admin/subscriptions/qr', session.token, {
        method: 'POST',
        body,
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not upload the subscription QR.')
      setSubscriptionQrFile(null)
      setMessage('Subscription payment QR updated.')
      await Promise.all([loadSubscriptions(), loadSubscriptionQr()])
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not upload the subscription QR.')
    } finally {
      setSaving(false)
    }
  }
  const removeSubscriptionQr = async () => {
    setSaving(true)
    setError('')
    try {
      const response = await authenticatedApiFetch('/api/admin/subscriptions/qr', session.token, { method: 'DELETE' })
      if (!response.ok) {
        const result = await response.json() as { error?: string }
        throw new Error(result.error || 'Could not remove the subscription QR.')
      }
      setMessage('Subscription payment QR removed.')
      await Promise.all([loadSubscriptions(), loadSubscriptionQr()])
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not remove the subscription QR.')
    } finally {
      setSaving(false)
    }
  }
  const grantSubscription = async (pharmacyId: number) => {
    const reason = subscriptionGrantReasons[pharmacyId]?.trim() ?? ''
    if (reason.length < 3) {
      setError('Enter an admin note of at least 3 characters. Access is granted for 30 days.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const response = await authenticatedApiFetch(`/api/admin/subscriptions/${pharmacyId}/grant`, session.token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      })
      const result = await response.json() as { error?: string; validUntil?: string }
      if (!response.ok) throw new Error(result.error || 'Could not grant pharmacy access.')
      if (!result.validUntil) throw new Error('The server did not return the calculated subscription expiry date.')
      setMessage(`30-day subscription access granted through ${new Date(`${result.validUntil}T00:00:00`).toLocaleDateString()}.`)
      setSubscriptionGrantReasons((current) => ({ ...current, [pharmacyId]: '' }))
      await loadSubscriptions()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not grant pharmacy access.')
    } finally {
      setSaving(false)
    }
  }
  const rejectSubscriptionPayment = async (pharmacyId: number) => {
    const reason = subscriptionRejectionReasons[pharmacyId]?.trim() ?? ''
    if (reason.length < 3) {
      setError('Enter a payment review note of at least 3 characters before rejecting.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const response = await authenticatedApiFetch(`/api/admin/subscriptions/${pharmacyId}/reject`, session.token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not reject the payment request.')
      setMessage('Payment request rejected. The pharmacy can submit a new request.')
      setSubscriptionRejectionReasons((current) => ({ ...current, [pharmacyId]: '' }))
      await loadSubscriptions()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not reject the payment request.')
    } finally {
      setSaving(false)
    }
  }

  const viewSubscriptionDetails = async (item: AdminSubscription) => {
    setViewingSubscription(item)
    setSubscriptionDetails(null)
    setSubscriptionDetailsError('')
    setSubscriptionDetailsLoading(true)
    try {
      const response = await authenticatedApiFetch(`/api/admin/subscriptions/${item.pharmacyId}/details`, session.token)
      const result = await response.json() as AdminSubscriptionDetails & { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not load pharmacy details.')
      setSubscriptionDetails(result)
    } catch (reason) {
      setSubscriptionDetailsError(reason instanceof Error ? reason.message : 'Could not load pharmacy details.')
    } finally {
      setSubscriptionDetailsLoading(false)
    }
  }

  const pendingSubscriptionRequests = subscriptions.filter((item) => item.paymentRequestStatus === 'pending')
  const activeSubscriptions = subscriptions.filter((item) => item.active && item.paymentRequestStatus !== 'pending')
  const pausedSubscriptions = subscriptions.filter((item) => !item.active && item.paymentRequestStatus !== 'pending')
  const renderSubscriptionCard = (item: AdminSubscription) => {
    const statusLabel = item.active ? 'Active' : 'Paused'
    const requestLabel = item.paymentRequestStatus
      ? item.paymentRequestStatus === 'pending' ? 'Payment review pending' : `Payment ${item.paymentRequestStatus}`
      : 'No payment request'
    return (
      <article className="admin-subscription-pharmacy" key={item.pharmacyId}>
        <header className="admin-subscription-pharmacy-heading">
          <div>
            <h4>{item.pharmacyName}</h4>
            <p>{[item.city, item.state].filter(Boolean).join(', ') || item.email || 'Pharmacy account'}</p>
            {item.hasPaymentProof && item.paymentRequestId !== null && (
              <AdminSubscriptionPaymentProof
                key={item.paymentRequestId}
                pharmacyId={item.pharmacyId}
                paymentRequestId={item.paymentRequestId}
                token={session.token}
              />
            )}
          </div>
          <span className={`admin-status-pill ${item.active ? 'approved' : 'incomplete'}`}>{statusLabel}</span>
        </header>
        <dl className="admin-subscription-details">
          <div><dt>30-day access through</dt><dd>{item.validUntil ? new Date(`${item.validUntil}T00:00:00`).toLocaleDateString() : 'No subscription'}</dd></div>
          <div><dt>Payment status</dt><dd>{requestLabel}</dd></div>
          {item.paymentRequestedAt && <div><dt>Request received</dt><dd>{new Date(item.paymentRequestedAt).toLocaleString()}</dd></div>}
        </dl>
        {item.paymentResolutionNote && <p className="admin-subscription-help">Latest review note: {item.paymentResolutionNote}</p>}
        <div className="admin-subscription-grant">
          <div className="admin-subscription-duration"><span>Access duration</span><strong>30 days from grant date</strong></div>
          <label>Admin note
            <input
              type="text"
              minLength={3}
              maxLength={500}
              value={subscriptionGrantReasons[item.pharmacyId] ?? ''}
              placeholder="e.g. UPI payment confirmed"
              onChange={(event) => setSubscriptionGrantReasons((current) => ({ ...current, [item.pharmacyId]: event.target.value }))}
            />
          </label>
          <button type="button" className="primary-cta dark" disabled={saving} onClick={() => void grantSubscription(item.pharmacyId)}>
            {item.active ? 'Renew for 30 days' : 'Grant 30-day access'}
          </button>
        </div>
        {item.paymentRequestStatus === 'pending' && (
          <div className="admin-subscription-reject">
            <label>Payment review note
              <input
                type="text"
                minLength={3}
                maxLength={500}
                value={subscriptionRejectionReasons[item.pharmacyId] ?? ''}
                placeholder="Required if payment cannot be confirmed"
                onChange={(event) => setSubscriptionRejectionReasons((current) => ({ ...current, [item.pharmacyId]: event.target.value }))}
              />
            </label>
            <button type="button" className="quiet-action danger-action" disabled={saving} onClick={() => void rejectSubscriptionPayment(item.pharmacyId)}>Reject request</button>
          </div>
        )}
        <button
          type="button"
          className="admin-subscription-view"
          disabled={subscriptionDetailsLoading}
          onClick={() => void viewSubscriptionDetails(item)}
        >
          View pharmacy details
        </button>
      </article>
    )
  }
  const subscriptionGroups: Array<{
    id: 'active' | 'pending' | 'paused'
    title: string
    items: AdminSubscription[]
    emptyMessage: string
  }> = [
    { id: 'active', title: 'Active', items: activeSubscriptions, emptyMessage: 'No active pharmacy subscriptions.' },
    { id: 'pending', title: 'Pending', items: pendingSubscriptionRequests, emptyMessage: 'No payment requests are waiting for review.' },
    { id: 'paused', title: 'Paused', items: pausedSubscriptions, emptyMessage: 'No paused pharmacy accounts.' },
  ]
  const selectedSubscriptionGroup = subscriptionGroups.find((group) => group.id === subscriptionFilter) ?? subscriptionGroups[0]

  const screens: Array<{ id: AdminScreen; label: string; icon: LucideIcon }> = [
    { id: 'overview', label: 'Dashboard', icon: Home },
    { id: 'queue', label: 'Review queue', icon: ClipboardList },
    { id: 'directory', label: 'Pharmacies', icon: Store },
    { id: 'catalogue', label: 'Medicine catalogue', icon: Pill },
    { id: 'subscription', label: 'Subscriptions', icon: CreditCard },
    { id: 'audit', label: 'Audit history', icon: ShieldCheck },
  ]
  const adminHeaderTitles: Record<AdminScreen, string> = {
    overview: 'Marketplace dashboard',
    queue: 'Pharmacy review queue',
    review: selectedPharmacy ? `Review: ${selectedPharmacy.name}` : 'Pharmacy review',
    directory: 'Pharmacy directory',
    audit: 'Audit history',
    catalogue: 'Medicine catalogue',
    subscription: 'Pharmacy subscriptions',
  }
  const goBack = () => {
    setError('')
    setMessage('')
    if (screen === 'review') {
      setScreen('queue')
    } else if (screen !== 'overview') {
      setScreen('overview')
    }
  }
  return (
    <main className="admin-page">
      <ScrollPageHeader
        key={adminHeaderTitles[screen]}
        title={adminHeaderTitles[screen]}
        onBack={goBack}
        backDisabled={screen === 'overview'}
      />
      <header className="admin-header">
        <div className="admin-brand"><div className="brand-mark">P+</div><div><h1>Administration</h1><p>Verified marketplace operations</p></div></div>
        <button className="quiet-action" onClick={onSignOut}><LogOut className="icon" /> Sign out</button>
      </header>
      <nav className="admin-nav" aria-label="Administration workspace">
        {screens.map(({ id, label, icon: Icon }) => (
          <button type="button" className={screen === id ? 'active' : ''} key={id} onClick={() => { setScreen(id); setError(''); setMessage('') }}>
            <Icon className="icon" />{label}
          </button>
        ))}
      </nav>
      {message && <p className="admin-notice" role="status">{message}</p>}
      {error && <p className="auth-error" role="alert">{error}</p>}
      {loading && <p className="admin-loading">Loading verified administration data…</p>}

      {screen === 'overview' && overview && (
        <section className="admin-content" aria-labelledby="admin-dashboard-title">
          <div className="admin-title-row"><div><span className="admin-eyebrow">A01 · Overview</span><h2 id="admin-dashboard-title">Marketplace dashboard</h2><p>Live totals from the platform database.</p></div><button className="quiet-action" type="button" onClick={() => void refreshOverview().catch((reason) => setError(String(reason)))}><RefreshCw className="icon" /> Refresh</button></div>
          <div className="admin-stats">
            <article><span>Pharmacy review queue</span><strong>{overview.reviewQueueCount}</strong><small>Submitted applications awaiting review</small></article>
            <article><span>Approved pharmacies</span><strong>{overview.pharmacyStatuses.approved || 0}</strong><small>Marketplace status</small></article>
            <article><span>Registered accounts</span><strong>{Object.values(overview.accounts).reduce((sum, count) => sum + count, 0)}</strong><small>{overview.accounts.admin || 0} admin accounts</small></article>
            <article><span>Delivered order value</span><strong>₹{overview.deliveredOrderValue.toFixed(2)}</strong><small>Not payment settlement</small></article>
          </div>
          {!overview.evidenceApprovalAvailable && <p className="admin-blocker"><ShieldCheck className="icon" />{overview.evidenceApprovalBlocker || 'Evidence approval is unavailable.'}</p>}
          <div className="admin-grid">
            <article><div className="admin-card-heading"><h3>Pharmacy applications</h3><button type="button" className="admin-inline-action" onClick={() => setScreen('queue')}>Open queue <ArrowUpRight className="icon" /></button></div>
              <div className="admin-status-list">
                <div><span>Awaiting review</span><strong>{overview.reviewQueueCount}</strong></div>
                <div><span>Verification not submitted</span><strong>{overview.incompleteVerificationCount}</strong></div>
                {['approved', 'rejected', 'revoked'].map((status) => (
                  <div key={status}><span>{status}</span><strong>{overview.pharmacyStatuses[status] || 0}</strong></div>
                ))}
              </div>
            </article>
            <article><h3>Low-stock inventory</h3>{overview.lowStock.length ? overview.lowStock.map((item) => <p className="admin-data-row" key={item.id}><strong>{item.name}</strong><span>{item.stock}/{item.reorderLevel} · {item.pharmacyName}</span></p>) : <p className="admin-empty">No low-stock records.</p>}</article>
            <article className="admin-orders-card"><h3>Recent orders</h3>{overview.recentOrders.length ? overview.recentOrders.map((order) => <p className="admin-data-row" key={order.id}><strong>{order.orderNumber}</strong><span>{order.status} · ₹{order.total.toFixed(2)} · {order.pharmacyName}</span></p>) : <p className="admin-empty">No order records.</p>}</article>
          </div>
        </section>
      )}

      {screen === 'queue' && (
        <section className="admin-content" aria-labelledby="admin-queue-title">
          <div className="admin-title-row"><div><span className="admin-eyebrow">A02 · Applications</span><h2 id="admin-queue-title">Pharmacy review queue</h2><p>Only submitted verification packages appear under Pending. Incomplete pharmacy registrations are listed separately.</p></div><label className="admin-filter">Application status<select value={queueStatus} onChange={(event) => setQueueStatus(event.target.value)}><option value="pending">Pending review</option><option value="incomplete">Verification not submitted</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="revoked">Revoked</option><option value="all">All statuses</option></select></label></div>
          <div className="admin-record-list">{pharmacies.map((item) => {
            const submittedLabel = item.submittedAt ? new Date(item.submittedAt).toLocaleDateString() : 'Verification not submitted'
            return (
              <article className="admin-record" key={item.id}>
                <div>
                  <div className="admin-record-heading"><h3>{item.name}</h3><span className={`admin-status-pill ${adminPharmacyStatusClass(item)}`}>{adminPharmacyStatusLabel(item)}</span></div>
                  <p>{[item.city, item.state].filter(Boolean).join(', ') || 'Location not provided'} · {submittedLabel}</p>
                  <p>{item.verificationSubmitted
                    ? `${item.licenseNumber ? `License ${item.licenseNumber}` : 'License details incomplete'} · ${item.evidenceAvailable ? 'Evidence scanned' : 'Evidence unavailable'}`
                    : 'No license details or evidence have been submitted.'}</p>
                </div>
                <button type="button" className="primary-cta dark" onClick={() => openReview(item.id)}>
                  {item.verificationSubmitted ? 'Open review' : 'View profile'} <ArrowUpRight className="icon" />
                </button>
              </article>
            )
          })}{!pharmacies.length && !loading && <p className="admin-empty">No applications match this status.</p>}</div>
        </section>
      )}

      {screen === 'review' && (
        <section className="admin-content" aria-labelledby="admin-review-title">
          <div className="admin-title-row"><div><span className="admin-eyebrow">A03 · Secure decision</span><h2 id="admin-review-title">{selectedPharmacy && !selectedPharmacy.verificationSubmitted ? 'Verification not submitted' : 'Review pharmacy application'}</h2><p>{selectedPharmacy && !selectedPharmacy.verificationSubmitted ? 'This pharmacy account is registered, but the owner has not submitted licensing details or evidence for review.' : 'Approval is unavailable until current license details and scanned private evidence are verified.'}</p></div><button type="button" className="quiet-action" onClick={() => setScreen('queue')}><ArrowLeft className="icon" /> Back to queue</button></div>
          {selectedPharmacy && <div className="admin-review-layout">
            <article className="admin-detail-card"><div className="admin-record-heading"><h3>{selectedPharmacy.name}</h3><span className={`admin-status-pill ${adminPharmacyStatusClass(selectedPharmacy)}`}>{adminPharmacyStatusLabel(selectedPharmacy)}</span></div>
              {!selectedPharmacy.verificationSubmitted && <p className="admin-incomplete-notice" role="status">No verification has been submitted. The pharmacy remains hidden from customers; ask the owner to complete the verification form before reviewing an application.</p>}
              <dl className="admin-detail-list">
                <div><dt>Registration</dt><dd>{selectedPharmacy.registrationNumber || 'Not provided'}</dd></div>
                <div><dt>Drug license</dt><dd>{selectedPharmacy.licenseNumber || 'Not provided'}</dd></div>
                <div><dt>License expiry</dt><dd>{selectedPharmacy.licenseExpiryDate || 'Not provided'}</dd></div>
                <div><dt>Authorized pharmacist</dt><dd>{selectedPharmacy.authorizedPharmacistName || 'Not provided'}</dd></div>
                <div><dt>Pharmacist registration</dt><dd>{selectedPharmacy.authorizedPharmacistRegistration || 'Not provided'}</dd></div>
                <div><dt>Evidence</dt><dd>{selectedPharmacy.evidenceAvailable ? `${selectedPharmacy.evidenceMimeType || 'Document'} · scanned ${selectedPharmacy.evidenceScannedAt ? new Date(selectedPharmacy.evidenceScannedAt).toLocaleString() : ''}` : 'No verified document'}</dd></div>
                <div><dt>Contact</dt><dd>{selectedPharmacy.email || 'Email unavailable'}{selectedPharmacy.phone ? ` · ${selectedPharmacy.phone}` : ''}</dd></div>
              </dl>
              {selectedPharmacy.evidenceAvailable && <button type="button" className="quiet-action" onClick={() => void downloadEvidence()}>Download secure evidence <ArrowUpRight className="icon" /></button>}
              {!selectedPharmacy.approvalEligible && <p className="admin-blocker"><ShieldCheck className="icon" />{selectedPharmacy.approvalBlocker || 'Approval requirements are not met.'}</p>}
              {selectedPharmacy.rejectionReason && <p className="admin-decision-note">Previous decision: {selectedPharmacy.rejectionReason}</p>}
            </article>
            {selectedPharmacy.verificationSubmitted && <article className="admin-decision-card"><h3>Record decision</h3><p>Rejection and revocation require an audit note. The server independently validates approval eligibility.</p>
              <label>Decision note<textarea value={decisionReason} onChange={(event) => setDecisionReason(event.target.value)} maxLength={500} placeholder="Required for rejection or revocation" /></label>
              <div className="admin-decision-actions"><button type="button" className="primary-cta dark" disabled={saving || !selectedPharmacy.approvalEligible} onClick={() => void decide('approved')}>Approve pharmacy</button><button type="button" className="quiet-action danger-action" disabled={saving} onClick={() => void decide('rejected')}>Reject application</button>{selectedPharmacy.approvalStatus === 'approved' && <button type="button" className="quiet-action danger-action" disabled={saving} onClick={() => void decide('revoked')}>Revoke approval</button>}</div>
            </article>}
          </div>}
          {!selectedPharmacy && !loading && <p className="admin-empty">Select an application from the review queue to inspect it.</p>}
        </section>
      )}

      {screen === 'directory' && (
        <section className="admin-content" aria-labelledby="admin-directory-title">
          <div className="admin-title-row"><div><span className="admin-eyebrow">A04 · Marketplace</span><h2 id="admin-directory-title">Pharmacy directory</h2><p>Search real pharmacy records and inspect their approval state.</p></div><div className="admin-directory-filters"><label className="admin-filter">Status<select value={directoryStatus} onChange={(event) => setDirectoryStatus(event.target.value)}><option value="all">All pharmacies</option><option value="pending">Pending review</option><option value="incomplete">Verification not submitted</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="revoked">Revoked</option></select></label><label className="admin-search"><Search className="icon" /><input value={directorySearch} onChange={(event) => setDirectorySearch(event.target.value)} placeholder="Search name, city, email" /></label></div></div>
          <div className="admin-record-list">{pharmacies.map((item) => <article className="admin-record" key={item.id}><div><div className="admin-record-heading"><h3>{item.name}</h3><span className={`admin-status-pill ${adminPharmacyStatusClass(item)}`}>{adminPharmacyStatusLabel(item)}</span></div><p>{[item.address, item.city, item.state].filter(Boolean).join(', ') || 'Address not provided'}</p><p>{item.email || 'Email unavailable'}{item.phone ? ` · ${item.phone}` : ''}</p></div><button type="button" className="quiet-action" onClick={() => openReview(item.id)}>View details <ArrowUpRight className="icon" /></button></article>)}{!pharmacies.length && !loading && <p className="admin-empty">No pharmacies match this search.</p>}</div>
        </section>
      )}

      {screen === 'subscription' && (
        <section className="admin-content" aria-labelledby="admin-subscription-title">
          <div className="admin-title-row">
            <div>
              <span className="admin-eyebrow">A06 · Billing and access</span>
              <h2 id="admin-subscription-title">Pharmacy subscriptions</h2>
              <p>Manage the shared ₹499 payment QR, review payment requests and grant a fixed 30-day period from the grant date.</p>
            </div>
          </div>
          <div className="admin-subscription-layout">
            <article className="admin-subscription-qr-card">
              <div className="admin-card-heading">
                <div><h3>Payment QR</h3><p>Shown to pharmacy owners when they choose Ready to buy.</p></div>
                <span className={`admin-status-pill ${subscriptionQrAvailable ? 'approved' : 'incomplete'}`}>
                  {subscriptionQrAvailable ? 'Configured' : 'Not configured'}
                </span>
              </div>
              {subscriptionQrDataUrl && (
                <img className="admin-subscription-qr-preview" src={subscriptionQrDataUrl} alt="Current subscription payment QR" />
              )}
              <form className="admin-subscription-upload" onSubmit={(event) => void uploadSubscriptionQr(event)}>
                <label>Upload QR image (PNG, JPEG or WebP, max 1 MB)
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(event) => setSubscriptionQrFile(event.target.files?.[0] ?? null)}
                  />
                </label>
                <div className="admin-subscription-actions">
                  <button type="submit" className="primary-cta dark" disabled={saving || !subscriptionQrFile}>
                    {saving ? 'Saving…' : subscriptionQrAvailable ? 'Replace QR' : 'Upload QR'}
                  </button>
                  {subscriptionQrAvailable && <button type="button" className="quiet-action danger-action" disabled={saving} onClick={() => void removeSubscriptionQr()}>Remove QR</button>}
                </div>
              </form>
              <p className="admin-subscription-help">Owners pay ₹499 for 30 days through this QR. Payment is not automatically verified; grant access only after confirming the payment.</p>
            </article>
            <article className="admin-subscription-summary">
              <h3>Access policy</h3>
              <p><strong>₹499 / 30 days</strong> · access expires 30 days after the administrator grants it.</p>
              <p>When access expires, the pharmacy workspace is paused and its medicines are hidden from customers. Existing medicines, orders, stock and account data remain stored.</p>
              <p>After confirming payment, grant a new 30-day period and add a short audit note. The owner can then continue from the same saved workspace.</p>
            </article>
          </div>
          <div className="admin-subscription-list-heading">
            <h3>Pharmacy subscriptions</h3>
            <button type="button" className="quiet-action" disabled={saving || loading} onClick={() => void Promise.all([loadSubscriptions(), loadSubscriptionQr()]).catch((reason) => setError(String(reason)))}><RefreshCw className="icon" /> Refresh</button>
          </div>
          <div className="admin-subscription-tabs" role="tablist" aria-label="Filter pharmacy subscriptions">
            {subscriptionGroups.map((group) => (
              <button
                type="button"
                role="tab"
                aria-selected={subscriptionFilter === group.id}
                aria-controls="admin-subscription-tabpanel"
                className={subscriptionFilter === group.id ? 'selected' : ''}
                key={group.id}
                onClick={() => setSubscriptionFilter(group.id)}
              >
                {group.title}<span>{group.items.length}</span>
              </button>
            ))}
          </div>
          <section
            className="admin-subscription-tabpanel"
            id="admin-subscription-tabpanel"
            role="tabpanel"
            aria-label={`${selectedSubscriptionGroup.title} pharmacies`}
          >
            {selectedSubscriptionGroup.items.length
              ? <div className="admin-subscription-list">{selectedSubscriptionGroup.items.map(renderSubscriptionCard)}</div>
              : !loading && <p className="admin-empty">{selectedSubscriptionGroup.emptyMessage}</p>}
            {!subscriptions.length && !loading && <p className="admin-empty">No pharmacy accounts are available.</p>}
          </section>
          {viewingSubscription && (
            <div className="admin-subscription-view-backdrop" onMouseDown={(event) => {
              if (event.target === event.currentTarget && !subscriptionDetailsLoading) setViewingSubscription(null)
            }}>
              <section
                className="admin-subscription-profile-dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="admin-subscription-details-title"
                onKeyDown={(event) => {
                  if (event.key === 'Escape' && !subscriptionDetailsLoading) setViewingSubscription(null)
                }}
              >
                <header className="admin-subscription-profile-heading">
                  <div>
                    <span className="admin-eyebrow">PHARMACY PROFILE</span>
                    <h2 id="admin-subscription-details-title">{subscriptionDetails?.pharmacy.name ?? viewingSubscription.pharmacyName}</h2>
                    <p>{viewingSubscription.active ? 'Subscription active' : 'Subscription paused'} · {viewingSubscription.validUntil ? `access through ${new Date(`${viewingSubscription.validUntil}T00:00:00`).toLocaleDateString()}` : 'no subscription granted'}</p>
                  </div>
                  <button type="button" className="quiet-action" aria-label="Close pharmacy details" autoFocus onClick={() => setViewingSubscription(null)} disabled={subscriptionDetailsLoading}><X className="icon" /></button>
                </header>
                {subscriptionDetailsLoading && <p className="admin-loading" role="status">Loading pharmacy profile and sales summary…</p>}
                {subscriptionDetailsError && <p className="auth-error" role="alert">{subscriptionDetailsError}</p>}
                {subscriptionDetails && (
                  <>
                    <section className="admin-subscription-profile-section" aria-labelledby="admin-subscription-performance-title">
                      <div className="admin-subscription-profile-section-heading">
                        <div><h3 id="admin-subscription-performance-title">Business performance</h3><p>Verified figures from this pharmacy’s catalog and paid orders.</p></div>
                        <span className={`admin-status-pill ${subscriptionDetails.pharmacy.approvalStatus === 'approved' ? 'approved' : 'incomplete'}`}>{subscriptionDetails.pharmacy.approvalStatus}</span>
                      </div>
                      <div className="admin-subscription-metrics">
                        <article><span>Products uploaded</span><strong>{subscriptionDetails.products.totalProducts.toLocaleString('en-IN')}</strong></article>
                        <article><span>Currently listed</span><strong>{subscriptionDetails.products.listedProducts.toLocaleString('en-IN')}</strong></article>
                        <article><span>Revenue today</span><strong>{formatAdminCurrency(subscriptionDetails.revenue.today)}</strong></article>
                        <article><span>Last 7 days</span><strong>{formatAdminCurrency(subscriptionDetails.revenue.week)}</strong></article>
                        <article><span>Last 30 days</span><strong>{formatAdminCurrency(subscriptionDetails.revenue.month)}</strong></article>
                        <article><span>Paid orders · 30 days</span><strong>{subscriptionDetails.revenue.paidOrdersLast30Days.toLocaleString('en-IN')}</strong></article>
                      </div>
                      <p className="admin-subscription-revenue-definition">{subscriptionDetails.revenueDefinition}</p>
                    </section>
                    <div className="admin-subscription-profile-columns">
                      <section className="admin-subscription-profile-section" aria-labelledby="admin-subscription-contact-title">
                        <h3 id="admin-subscription-contact-title">Pharmacy and owner</h3>
                        <dl className="admin-subscription-profile-details">
                          <div><dt>Owner</dt><dd>{subscriptionDetails.pharmacy.ownerName || 'Not provided'}</dd></div>
                          <div><dt>Owner phone</dt><dd>{subscriptionDetails.pharmacy.ownerPhone || 'Not provided'}</dd></div>
                          <div><dt>Owner email</dt><dd>{subscriptionDetails.pharmacy.ownerEmail || 'Not provided'}</dd></div>
                          <div><dt>Pharmacy phone</dt><dd>{subscriptionDetails.pharmacy.phone || 'Not provided'}</dd></div>
                          <div><dt>Pharmacy email</dt><dd>{subscriptionDetails.pharmacy.email || 'Not provided'}</dd></div>
                          <div><dt>Address</dt><dd>{[
                            subscriptionDetails.pharmacy.address,
                            subscriptionDetails.pharmacy.city,
                            subscriptionDetails.pharmacy.state,
                            subscriptionDetails.pharmacy.postalCode,
                          ].filter(Boolean).join(', ') || 'Not provided'}</dd></div>
                          <div><dt>GSTIN</dt><dd>{subscriptionDetails.pharmacy.gstin || 'Not provided'}</dd></div>
                          <div><dt>Drug license</dt><dd>{subscriptionDetails.pharmacy.licenseNumber || subscriptionDetails.pharmacy.drugLicenseNumber || 'Not provided'}</dd></div>
                          <div><dt>Registration number</dt><dd>{subscriptionDetails.pharmacy.registrationNumber || 'Not provided'}</dd></div>
                          <div><dt>License expiry</dt><dd>{subscriptionDetails.pharmacy.licenseExpiryDate ? new Date(`${subscriptionDetails.pharmacy.licenseExpiryDate}T00:00:00`).toLocaleDateString() : 'Not provided'}</dd></div>
                          <div><dt>Account created</dt><dd>{new Date(subscriptionDetails.pharmacy.createdAt).toLocaleDateString()}</dd></div>
                          <div><dt>Payment review</dt><dd>{viewingSubscription.paymentRequestStatus ? viewingSubscription.paymentRequestStatus.replaceAll('_', ' ') : 'No request submitted'}</dd></div>
                        </dl>
                      </section>
                      <section className="admin-subscription-profile-section" aria-labelledby="admin-subscription-top-products-title">
                        <h3 id="admin-subscription-top-products-title">Top-selling products</h3>
                        <p className="admin-subscription-profile-caption">All-time ranking by units sold in paid orders.</p>
                        {subscriptionDetails.topProducts.length ? (
                          <div className="admin-subscription-products-table-wrap">
                            <table className="admin-subscription-products-table">
                              <thead><tr><th scope="col">Product</th><th scope="col">Units</th><th scope="col">Orders</th></tr></thead>
                              <tbody>{subscriptionDetails.topProducts.map((product, index) => (
                                <tr key={`${product.name}-${index}`}>
                                  <td><span className="admin-subscription-product-rank">{index + 1}</span>{product.name}</td>
                                  <td>{product.unitsSold.toLocaleString('en-IN')}</td>
                                  <td>{product.orders.toLocaleString('en-IN')}</td>
                                </tr>
                              ))}</tbody>
                            </table>
                          </div>
                        ) : <p className="admin-empty">No paid product sales have been recorded yet.</p>}
                      </section>
                    </div>
                  </>
                )}
              </section>
            </div>
          )}
        </section>
      )}

      {screen === 'audit' && (
        <section className="admin-content" aria-labelledby="admin-audit-title">
          <div className="admin-title-row"><div><span className="admin-eyebrow">A05 · Accountability</span><h2 id="admin-audit-title">Audit history</h2><p>Recorded review and evidence-access events only. Sensitive document contents are never included.</p></div><label className="admin-filter">Event category<select value={auditType} onChange={(event) => {
            const value = event.target.value
            if (value === 'all' || value === 'reviews' || value === 'access') setAuditType(value)
          }}><option value="all">All supported events</option><option value="reviews">Review decisions</option><option value="access">Admin and evidence access</option></select></label></div>
          <div className="admin-audit-list">{auditEvents.map((event) => <article className="admin-audit-event" key={event.id}><span className="admin-audit-icon"><ShieldCheck className="icon" /></span><div><h3>{event.action.replaceAll('_', ' ')}</h3><p>{event.pharmacyName || (event.entityType === 'admin' ? 'Administrator access' : 'Platform event')} · {event.actorName}</p></div><time dateTime={event.createdAt}>{new Date(event.createdAt).toLocaleString()}</time></article>)}{!auditEvents.length && !loading && <p className="admin-empty">No recorded events for this filter.</p>}</div>
        </section>
      )}
      {screen === 'catalogue' && <AdminMedicineCatalogueScreen session={session} />}
    </main>
  )
}

type CatalogueProductAdmin = {
  id: number
  name: string
  brandName: string | null
  genericName: string
  composition: string
  strength: string
  manufacturer: string
  barcode: string | null
  referenceImageUrl: string | null
  packQuantity: number
  packUnit: string
  prescriptionRequired: boolean
  status: 'pending' | 'approved' | 'rejected' | 'inactive'
  dataSource: string
  licenseReference: string
  categoryId: number
  category: string
  dosageFormId: number
  dosageForm: string
  rejectionReason: string | null
  createdAt: string
  reviewedAt: string | null
}

type CatalogueTaxonomyEntry = {
  id: number
  name: string
  parentId: number | null
  isActive: boolean
  sortOrder: number
}

type CatalogueRequestAdmin = {
  id: number
  name: string
  brandName: string | null
  genericName: string
  composition: string | null
  strength: string | null
  dosageForm: string | null
  manufacturer: string | null
  packDescription: string | null
  note: string | null
  status: string
  pharmacyId: number
  pharmacyName: string
  linkedProductId: number | null
  reviewReason: string | null
  createdAt: string
}

type CatalogueImportRowAdmin = {
  rowNumber: number
  rowData: Record<string, string | number | boolean | null>
  errors: string[]
  status: string
  duplicateProductId: number | null
  productId: number | null
}

type CatalogueImportAdmin = {
  id: number
  fileName: string
  dataSource: string
  licenseReference: string
  licenseConfirmed: boolean
  status: string
  totalRows: number
  validRows: number
  invalidRows: number
  duplicateRows: number
  createdAt: string
  committedAt: string | null
  rows?: CatalogueImportRowAdmin[]
}

type CatalogueAdminForm = {
  categoryId: string
  dosageFormId: string
  name: string
  brandName: string
  genericName: string
  composition: string
  strength: string
  manufacturer: string
  barcode: string
  referenceImageUrl: string
  packQuantity: string
  packUnit: string
  prescriptionRequired: boolean
  dataSource: string
  licenseReference: string
}

const emptyCatalogueAdminForm: CatalogueAdminForm = {
  categoryId: '',
  dosageFormId: '',
  name: '',
  brandName: '',
  genericName: '',
  composition: '',
  strength: '',
  manufacturer: '',
  barcode: '',
  referenceImageUrl: '',
  packQuantity: '',
  packUnit: '',
  prescriptionRequired: false,
  dataSource: '',
  licenseReference: '',
}

async function adminCatalogueRequest<T>(
  session: AccountSession,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await authenticatedApiFetch(path, session.token, init)
  const result = await response.json() as T & { error?: string }
  if (!response.ok) throw new Error(result.error || 'The medicine catalogue request failed.')
  return result
}

function AdminMedicineCatalogueScreen({ session }: { session: AccountSession }) {
  const [tab, setTab] = useState<'products' | 'requests' | 'imports' | 'taxonomy' | 'audit'>('products')
  const [status, setStatus] = useState<'all' | 'pending' | 'approved' | 'rejected' | 'inactive'>('all')
  const [requestStatus, setRequestStatus] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [products, setProducts] = useState<CatalogueProductAdmin[]>([])
  const [approvedProducts, setApprovedProducts] = useState<CatalogueProductAdmin[]>([])
  const [total, setTotal] = useState(0)
  const [categories, setCategories] = useState<CatalogueTaxonomyEntry[]>([])
  const [dosageForms, setDosageForms] = useState<CatalogueTaxonomyEntry[]>([])
  const [requests, setRequests] = useState<CatalogueRequestAdmin[]>([])
  const [imports, setImports] = useState<CatalogueImportAdmin[]>([])
  const [audit, setAudit] = useState<Array<{ id: number; action: string; entityType: string; entityId: number | null; details: unknown; actorName: string; createdAt: string }>>([])
  const [sourceStatus, setSourceStatus] = useState<{ configured: boolean; sources: Array<{ name: string; licenseReference: string }> } | null>(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [form, setForm] = useState<CatalogueAdminForm>(emptyCatalogueAdminForm)
  const [editingProductId, setEditingProductId] = useState<number | null>(null)
  const [reviewRequest, setReviewRequest] = useState<CatalogueRequestAdmin | null>(null)
  const [requestProductId, setRequestProductId] = useState('')
  const [requestReason, setRequestReason] = useState('')
  const [importFile, setImportFile] = useState<File | null>(null)
  const [importDataSource, setImportDataSource] = useState('')
  const [importLicenseReference, setImportLicenseReference] = useState('')
  const [importLicenseConfirmed, setImportLicenseConfirmed] = useState(false)
  const [selectedImport, setSelectedImport] = useState<CatalogueImportAdmin | null>(null)
  const [categoryName, setCategoryName] = useState('')
  const [categoryParentId, setCategoryParentId] = useState('')
  const [dosageFormName, setDosageFormName] = useState('')
  const [dosageFormParentId, setDosageFormParentId] = useState('')

  const loadProducts = useCallback(async () => {
    const params = new URLSearchParams({ status, page: String(page), pageSize: '30', ...(query.trim() ? { q: query.trim() } : {}) })
    const result = await adminCatalogueRequest<{ items: CatalogueProductAdmin[]; total: number }>(
      session,
      `/api/admin/medicine-catalogue?${params}`,
    )
    setProducts(result.items)
    setTotal(result.total)
  }, [page, query, session, status])
  const loadTaxonomy = useCallback(async () => {
    const result = await adminCatalogueRequest<{ categories: CatalogueTaxonomyEntry[]; dosageForms: CatalogueTaxonomyEntry[] }>(
      session,
      '/api/admin/medicine-catalogue/categories',
    )
    setCategories(result.categories)
    setDosageForms(result.dosageForms)
  }, [session])
  const loadSourceStatus = useCallback(async () => {
    const result = await adminCatalogueRequest<{ configured: boolean; sources: Array<{ name: string; licenseReference: string }> }>(
      session,
      '/api/admin/medicine-catalogue/source-status',
    )
    setSourceStatus(result)
  }, [session])
  const reload = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      await Promise.all([loadSourceStatus(), loadTaxonomy()])
      if (tab === 'products') await loadProducts()
      if (tab === 'requests') {
        const [requestResult, approvedResult] = await Promise.all([
          adminCatalogueRequest<{ items: CatalogueRequestAdmin[] }>(
            session,
            `/api/admin/medicine-catalogue/requests?status=${requestStatus}&pageSize=100`,
          ),
          adminCatalogueRequest<{ items: CatalogueProductAdmin[] }>(
            session,
            '/api/admin/medicine-catalogue?status=approved&pageSize=100',
          ),
        ])
        setRequests(requestResult.items)
        setApprovedProducts(approvedResult.items)
      }
      if (tab === 'imports') {
        const result = await adminCatalogueRequest<{ items: CatalogueImportAdmin[] }>(
          session,
          '/api/admin/medicine-catalogue/imports?pageSize=50',
        )
        setImports(result.items)
      }
      if (tab === 'audit') {
        const result = await adminCatalogueRequest<{ items: typeof audit }>(
          session,
          '/api/admin/medicine-catalogue/audit?pageSize=100',
        )
        setAudit(result.items)
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not load catalogue administration.')
    } finally {
      setLoading(false)
    }
  }, [loadProducts, loadSourceStatus, loadTaxonomy, requestStatus, session, tab])

  useEffect(() => { void reload() }, [reload])

  const updateProductField = (field: keyof CatalogueAdminForm, value: string | boolean) => {
    setForm((current) => ({ ...current, [field]: value }))
  }
  const chooseSource = (name: string) => {
    const source = sourceStatus?.sources.find((item) => item.name === name)
    setForm((current) => ({
      ...current,
      dataSource: name,
      licenseReference: source?.licenseReference ?? current.licenseReference,
    }))
  }
  const saveProduct = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    setMessage('')
    try {
      await adminCatalogueRequest(
        session,
        editingProductId
          ? `/api/admin/medicine-catalogue/${editingProductId}`
          : '/api/admin/medicine-catalogue',
        {
          method: editingProductId ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...form,
            categoryId: Number(form.categoryId),
            dosageFormId: Number(form.dosageFormId),
            packQuantity: Number(form.packQuantity),
          }),
        },
      )
      setMessage(editingProductId ? 'Catalogue product updated.' : 'Product created in pending review.')
      setForm(emptyCatalogueAdminForm)
      setEditingProductId(null)
      await loadProducts()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save this catalogue product.')
    } finally {
      setSaving(false)
    }
  }
  const editProduct = (product: CatalogueProductAdmin) => {
    setEditingProductId(product.id)
    setForm({
      categoryId: String(product.categoryId),
      dosageFormId: String(product.dosageFormId),
      name: product.name,
      brandName: product.brandName ?? '',
      genericName: product.genericName,
      composition: product.composition,
      strength: product.strength,
      manufacturer: product.manufacturer,
      barcode: product.barcode ?? '',
      referenceImageUrl: product.referenceImageUrl ?? '',
      packQuantity: String(product.packQuantity),
      packUnit: product.packUnit,
      prescriptionRequired: product.prescriptionRequired,
      dataSource: product.dataSource,
      licenseReference: product.licenseReference,
    })
  }
  const decideProduct = async (product: CatalogueProductAdmin, decision: 'approved' | 'rejected' | 'inactive') => {
    const reason = decision === 'rejected' ? window.prompt('Enter a rejection reason (3–500 characters).') ?? '' : ''
    if (decision === 'rejected' && reason.trim().length < 3) {
      setError('A rejection reason of at least 3 characters is required.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await adminCatalogueRequest(session, `/api/admin/medicine-catalogue/${product.id}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision,
          ...(reason ? { reason: reason.trim() } : {}),
        }),
      })
      setMessage(`Product ${decision}.`)
      await loadProducts()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not record the product decision.')
    } finally {
      setSaving(false)
    }
  }
  const decideRequest = async (decision: 'approved' | 'rejected') => {
    if (!reviewRequest) return
    if (decision === 'approved' && !requestProductId) {
      setError('Select an approved catalogue product to link to this request.')
      return
    }
    if (decision === 'rejected' && requestReason.trim().length < 3) {
      setError('A rejection reason of at least 3 characters is required.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await adminCatalogueRequest(session, `/api/admin/medicine-catalogue/requests/${reviewRequest.id}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision,
          ...(decision === 'approved' ? { catalogueProductId: Number(requestProductId) } : { reason: requestReason.trim() }),
        }),
      })
      setMessage(`Medicine request ${decision}.`)
      setReviewRequest(null)
      setRequestProductId('')
      setRequestReason('')
      await reload()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not record the medicine request decision.')
    } finally {
      setSaving(false)
    }
  }
  const downloadTemplate = async (extension: 'csv' | 'xlsx') => {
    setError('')
    try {
      const response = await authenticatedApiFetch(
        `/api/admin/medicine-catalogue/imports/template.${extension}`,
        session.token,
      )
      if (!response.ok) {
        const result = await response.json() as { error?: string }
        throw new Error(result.error || 'Could not download the template.')
      }
      const objectUrl = URL.createObjectURL(await response.blob())
      const link = document.createElement('a')
      link.href = objectUrl
      link.download = `pharma-plus-medicine-catalogue-template.${extension}`
      link.click()
      URL.revokeObjectURL(objectUrl)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not download the template.')
    }
  }
  const previewImport = async (event: FormEvent) => {
    event.preventDefault()
    if (!importFile) {
      setError('Choose a CSV or XLSX file to preview.')
      return
    }
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const body = new FormData()
      body.append('file', importFile)
      body.append('dataSource', importDataSource)
      body.append('licenseReference', importLicenseReference)
      body.append('licenseConfirmed', String(importLicenseConfirmed))
      const result = await adminCatalogueRequest<{ id: number }>(
        session,
        '/api/admin/medicine-catalogue/imports',
        { method: 'POST', body },
      )
      const preview = await adminCatalogueRequest<CatalogueImportAdmin>(
        session,
        `/api/admin/medicine-catalogue/imports/${result.id}`,
      )
      setSelectedImport(preview)
      setMessage('Import preview created. No medicine products have been added.')
      await reload()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not create an import preview.')
    } finally {
      setSaving(false)
    }
  }
  const openImport = async (id: number) => {
    setError('')
    try {
      const result = await adminCatalogueRequest<CatalogueImportAdmin>(
        session,
        `/api/admin/medicine-catalogue/imports/${id}`,
      )
      setSelectedImport(result)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not load this import preview.')
    }
  }
  const commitImport = async () => {
    if (!selectedImport) return
    setSaving(true)
    setError('')
    try {
      const result = await adminCatalogueRequest<{ imported: number; duplicates: number }>(
        session,
        `/api/admin/medicine-catalogue/imports/${selectedImport.id}/commit`,
        { method: 'POST' },
      )
      setMessage(`Import completed: ${result.imported} pending products, ${result.duplicates} duplicates skipped.`)
      setSelectedImport(null)
      await reload()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not commit this import.')
    } finally {
      setSaving(false)
    }
  }
  const addTaxonomyEntry = async (kind: 'categories' | 'dosage-forms') => {
    const name = kind === 'categories' ? categoryName.trim() : dosageFormName.trim()
    const parentId = kind === 'categories' ? categoryParentId : dosageFormParentId
    if (!name) {
      setError('Enter a name before adding a taxonomy entry.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await adminCatalogueRequest(session, `/api/admin/medicine-catalogue/${kind}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, parentId: parentId ? Number(parentId) : null }),
      })
      if (kind === 'categories') {
        setCategoryName('')
        setCategoryParentId('')
      } else {
        setDosageFormName('')
        setDosageFormParentId('')
      }
      setMessage('Catalogue taxonomy updated.')
      await loadTaxonomy()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not add the taxonomy entry.')
    } finally {
      setSaving(false)
    }
  }

  const editTaxonomyEntry = async (
    kind: 'categories' | 'dosage-forms',
    entry: CatalogueTaxonomyEntry,
  ) => {
    const name = window.prompt(`Edit ${kind === 'categories' ? 'category' : 'dosage form'} name`, entry.name)
    if (name === null || !name.trim()) return
    setSaving(true)
    setError('')
    try {
      await adminCatalogueRequest(session, `/api/admin/medicine-catalogue/${kind}/${entry.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim() }),
      })
      setMessage('Catalogue taxonomy updated.')
      await loadTaxonomy()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not edit this taxonomy entry.')
    } finally {
      setSaving(false)
    }
  }
  const setTaxonomyActive = async (
    kind: 'categories' | 'dosage-forms',
    entry: CatalogueTaxonomyEntry,
  ) => {
    const action = entry.isActive ? 'deactivate' : 'reactivate'
    if (!window.confirm(`${action === 'deactivate' ? 'Deactivate' : 'Reactivate'} ${entry.name}?`)) return
    setSaving(true)
    setError('')
    try {
      await adminCatalogueRequest(session, `/api/admin/medicine-catalogue/${kind}/${entry.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !entry.isActive }),
      })
      setMessage(`Catalogue entry ${action}d.`)
      await loadTaxonomy()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not update this taxonomy entry.')
    } finally {
      setSaving(false)
    }
  }

  const leafCategories = categories.filter((entry) => entry.isActive && !categories.some((child) => child.parentId === entry.id && child.isActive))
  const leafDosageForms = dosageForms.filter((entry) => entry.isActive && !dosageForms.some((child) => child.parentId === entry.id && child.isActive))
  const sourceIsApproved = sourceStatus?.sources.some((source) =>
    source.name === importDataSource.trim() && source.licenseReference === importLicenseReference.trim(),
  ) ?? false
  const pageCount = Math.max(1, Math.ceil(total / 30))
  const tabs: Array<{ id: typeof tab; label: string }> = [
    { id: 'products', label: 'Products' },
    { id: 'requests', label: 'Pharmacy requests' },
    { id: 'imports', label: 'Bulk import' },
    { id: 'taxonomy', label: 'Categories & forms' },
    { id: 'audit', label: 'Audit log' },
  ]

  return (
    <section className="admin-content catalogue-admin" aria-labelledby="admin-catalogue-title">
      <div className="admin-title-row">
        <div>
          <span className="admin-eyebrow">A06 · Master data</span>
          <h2 id="admin-catalogue-title">Medicine catalogue</h2>
          <p>Verified product variants only. Existing pharmacy-entered products remain separate and unchanged.</p>
        </div>
        <button type="button" className="quiet-action" onClick={() => void reload()} disabled={loading}>
          <RefreshCw className="icon" /> Refresh
        </button>
      </div>
      <p className={sourceStatus?.configured ? 'catalogue-source-status ready' : 'catalogue-source-status'}>
        {sourceStatus?.configured
          ? `Approved source configured: ${sourceStatus.sources.map((source) => source.name).join(', ')}.`
          : 'No approved licensed medicine source is configured. Product approval and import commit remain disabled; no production medicine data is present.'}
      </p>
      <nav className="catalogue-subnav" aria-label="Medicine catalogue management">
        {tabs.map(({ id, label }) => (
          <button type="button" className={tab === id ? 'active' : ''} key={id} onClick={() => { setTab(id); setError(''); setMessage('') }}>
            {label}
          </button>
        ))}
      </nav>
      {message && <p className="admin-notice" role="status">{message}</p>}
      {error && <div className="catalogue-error" role="alert"><span>{error}</span><button type="button" className="quiet-action" onClick={() => void reload()}>Retry</button></div>}
      {loading && <p className="admin-loading" role="status">Loading catalogue data…</p>}

      {tab === 'products' && (
        <div className="catalogue-layout">
          <article className="catalogue-panel">
            <div className="catalogue-panel-heading">
              <h3>{editingProductId ? `Edit product #${editingProductId}` : 'Add catalogue product'}</h3>
              {editingProductId && <button type="button" className="quiet-action" onClick={() => { setEditingProductId(null); setForm(emptyCatalogueAdminForm) }}>Cancel edit</button>}
            </div>
            <p className="catalogue-help">New entries start in pending review. Use only a source and license explicitly approved in deployment configuration.</p>
            <form className="catalogue-form-grid" onSubmit={(event) => void saveProduct(event)}>
              <label>Category<select required value={form.categoryId} onChange={(event) => updateProductField('categoryId', event.target.value)}><option value="">Select a leaf category</option>{leafCategories.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select></label>
              <label>Dosage form<select required value={form.dosageFormId} onChange={(event) => updateProductField('dosageFormId', event.target.value)}><option value="">Select a leaf dosage form</option>{leafDosageForms.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select></label>
              <label>Product name<input required maxLength={200} value={form.name} onChange={(event) => updateProductField('name', event.target.value)} /></label>
              <label>Brand name<input maxLength={200} value={form.brandName} onChange={(event) => updateProductField('brandName', event.target.value)} /></label>
              <label>Generic name<input required maxLength={200} value={form.genericName} onChange={(event) => updateProductField('genericName', event.target.value)} /></label>
              <label>Composition<input required maxLength={500} value={form.composition} onChange={(event) => updateProductField('composition', event.target.value)} /></label>
              <label>Strength<input required maxLength={100} value={form.strength} onChange={(event) => updateProductField('strength', event.target.value)} /></label>
              <label>Manufacturer<input required maxLength={200} value={form.manufacturer} onChange={(event) => updateProductField('manufacturer', event.target.value)} /></label>
              <label>Barcode<input maxLength={100} value={form.barcode} onChange={(event) => updateProductField('barcode', event.target.value)} /></label>
              <label>Verified reference image URL<input type="url" maxLength={2048} value={form.referenceImageUrl} onChange={(event) => updateProductField('referenceImageUrl', event.target.value)} /></label>
              <label>Pack quantity<input required type="number" min="1" max="1000000" step="1" value={form.packQuantity} onChange={(event) => updateProductField('packQuantity', event.target.value)} /></label>
              <label>Pack unit<input required maxLength={50} placeholder="tablet, mL, sachet" value={form.packUnit} onChange={(event) => updateProductField('packUnit', event.target.value)} /></label>
              <label>Data source<input required list="catalogue-approved-sources" maxLength={200} value={form.dataSource} onChange={(event) => chooseSource(event.target.value)} /><datalist id="catalogue-approved-sources">{sourceStatus?.sources.map((source) => <option key={source.name} value={source.name} />)}</datalist></label>
              <label>License reference<input required maxLength={300} value={form.licenseReference} onChange={(event) => updateProductField('licenseReference', event.target.value)} /></label>
              <label className="catalogue-checkbox"><input type="checkbox" checked={form.prescriptionRequired} onChange={(event) => updateProductField('prescriptionRequired', event.target.checked)} /> Prescription required</label>
              <button type="submit" className="primary-cta dark" disabled={saving || !sourceStatus?.configured}>{saving ? 'Saving…' : editingProductId ? 'Save changes' : 'Add pending product'}</button>
            </form>
          </article>
          <article className="catalogue-panel">
            <div className="catalogue-panel-heading"><h3>Catalogue products</h3><span>{total} total</span></div>
            <div className="catalogue-filter-row">
              <label>Status<select value={status} onChange={(event) => { setPage(1); setStatus(event.target.value as typeof status) }}><option value="all">All products</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="inactive">Inactive</option></select></label>
              <label className="admin-search"><Search className="icon" /><input value={query} onChange={(event) => { setPage(1); setQuery(event.target.value) }} placeholder="Name, generic, strength, maker" /></label>
            </div>
            <div className="catalogue-record-list">
              {products.map((product) => (
                <article className="catalogue-record" key={product.id}>
                  <div className="admin-record-heading"><h4>{product.name}</h4><span className={`admin-status-pill ${product.status}`}>{product.status}</span></div>
                  <p>{product.genericName} · {product.strength} · {product.dosageForm} · {product.packQuantity} {product.packUnit}</p>
                  <p>{product.manufacturer} · {product.dataSource} · {product.licenseReference}</p>
                  {product.rejectionReason && <p className="catalogue-rejection">{product.rejectionReason}</p>}
                  <div className="catalogue-record-actions">
                    <button type="button" className="quiet-action" onClick={() => editProduct(product)}>Edit</button>
                    {product.status !== 'approved' && <button type="button" className="quiet-action" disabled={saving || !sourceStatus?.configured} onClick={() => void decideProduct(product, 'approved')}>Approve</button>}
                    {product.status !== 'rejected' && <button type="button" className="quiet-action danger-action" disabled={saving} onClick={() => void decideProduct(product, 'rejected')}>Reject</button>}
                    {product.status !== 'inactive' && <button type="button" className="quiet-action" disabled={saving} onClick={() => void decideProduct(product, 'inactive')}>Deactivate</button>}
                  </div>
                </article>
              ))}
              {!products.length && !loading && <p className="admin-empty">No catalogue products match this filter.</p>}
            </div>
            <div className="catalogue-pagination"><button type="button" className="quiet-action" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Previous</button><span>Page {page} of {pageCount}</span><button type="button" className="quiet-action" disabled={page >= pageCount} onClick={() => setPage((current) => current + 1)}>Next</button></div>
          </article>
        </div>
      )}

      {tab === 'requests' && (
        <div className="catalogue-panel">
          <div className="catalogue-panel-heading"><div><h3>Pharmacy product requests</h3><p className="catalogue-help">Requests are scoped to their pharmacy; approval links only to an existing approved catalogue product.</p></div><label>Status<select value={requestStatus} onChange={(event) => setRequestStatus(event.target.value as typeof requestStatus)}><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="all">All requests</option></select></label></div>
          <div className="catalogue-record-list">
            {requests.map((request) => (
              <article className="catalogue-record" key={request.id}>
                <div className="admin-record-heading"><h4>{request.name}</h4><span className={`admin-status-pill ${request.status}`}>{request.status}</span></div>
                <p>{request.genericName} · {request.strength || 'Strength not supplied'} · {request.dosageForm || 'Form not supplied'} · {request.pharmacyName}</p>
                <p>{request.composition || 'Composition not supplied'} · {request.manufacturer || 'Manufacturer not supplied'} · {request.packDescription || 'Pack not supplied'}</p>
                {request.note && <p>{request.note}</p>}
                {request.reviewReason && <p className="catalogue-rejection">{request.reviewReason}</p>}
                {request.status === 'pending' && <button type="button" className="quiet-action" onClick={() => { setReviewRequest(request); setRequestReason(''); setRequestProductId('') }}>Review request</button>}
              </article>
            ))}
            {!requests.length && !loading && <p className="admin-empty">No medicine requests match this status.</p>}
          </div>
          {reviewRequest && (
            <form className="catalogue-request-review" onSubmit={(event) => { event.preventDefault(); void decideRequest('approved') }}>
              <h4>Review: {reviewRequest.name}</h4>
              <label>Link approved catalogue product<select value={requestProductId} onChange={(event) => setRequestProductId(event.target.value)}><option value="">Select an approved exact variant</option>{approvedProducts.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.genericName} · {product.strength} · #{product.id}</option>)}</select></label>
              <label>Rejection reason<textarea value={requestReason} onChange={(event) => setRequestReason(event.target.value)} maxLength={500} placeholder="Required only when rejecting" /></label>
              <div className="catalogue-record-actions"><button type="submit" className="primary-cta dark" disabled={saving || !requestProductId}>Approve and link</button><button type="button" className="quiet-action danger-action" disabled={saving || requestReason.trim().length < 3} onClick={() => void decideRequest('rejected')}>Reject request</button><button type="button" className="quiet-action" onClick={() => setReviewRequest(null)}>Cancel</button></div>
            </form>
          )}
        </div>
      )}

      {tab === 'imports' && (
        <div className="catalogue-layout">
          <article className="catalogue-panel">
            <div className="catalogue-panel-heading"><h3>CSV / Excel import</h3></div>
            <p className="catalogue-help">Import preview validates rows and duplicates without adding products. Commit creates pending review entries only and requires a configured licensed source.</p>
            <div className="catalogue-record-actions">
              <button type="button" className="quiet-action" onClick={() => void downloadTemplate('csv')}>Download CSV template</button>
              <button type="button" className="quiet-action" onClick={() => void downloadTemplate('xlsx')}>Download Excel template</button>
            </div>
            <form className="catalogue-form-grid" onSubmit={(event) => void previewImport(event)}>
              <label>CSV or XLSX file<input required type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(event) => setImportFile(event.target.files?.[0] ?? null)} /></label>
              <label>Data source<input required list="catalogue-approved-sources" value={importDataSource} onChange={(event) => setImportDataSource(event.target.value)} /></label>
              <label>License reference<input required value={importLicenseReference} onChange={(event) => setImportLicenseReference(event.target.value)} /></label>
              <label className="catalogue-checkbox"><input type="checkbox" checked={importLicenseConfirmed} onChange={(event) => setImportLicenseConfirmed(event.target.checked)} /> I confirm this file may be used under the stated license.</label>
              <button type="submit" className="primary-cta dark" disabled={saving}>{saving ? 'Checking file…' : 'Validate and preview'}</button>
            </form>
            {selectedImport && (
              <div className="catalogue-import-preview">
                <h4>Preview #{selectedImport.id} · {selectedImport.fileName}</h4>
                <p>{selectedImport.totalRows} rows · {selectedImport.validRows} valid · {selectedImport.invalidRows} invalid · {selectedImport.duplicateRows} duplicates</p>
                <p>Source: {selectedImport.dataSource} · License: {selectedImport.licenseReference} · {selectedImport.licenseConfirmed ? 'confirmed' : 'not confirmed'}</p>
                <div className="catalogue-import-rows">
                  {(selectedImport.rows ?? []).map((row) => (
                    <article key={row.rowNumber}><strong>Row {row.rowNumber} · {row.status}</strong><span>{String(row.rowData.name ?? 'Unnamed row')} · {String(row.rowData.genericName ?? '')}</span>{row.errors.map((rowError) => <small key={rowError}>{rowError}</small>)}</article>
                  ))}
                </div>
                {selectedImport.status === 'preview' && (
                  <button type="button" className="primary-cta dark" disabled={saving || !sourceIsApproved || !selectedImport.licenseConfirmed || selectedImport.validRows < 1} onClick={() => void commitImport()}>
                    {saving ? 'Committing…' : 'Commit valid rows as pending'}
                  </button>
                )}
              </div>
            )}
          </article>
          <article className="catalogue-panel">
            <h3>Import history</h3>
            <div className="catalogue-record-list">
              {imports.map((item) => <article className="catalogue-record" key={item.id}><div className="admin-record-heading"><h4>{item.fileName}</h4><span className={`admin-status-pill ${item.status}`}>{item.status}</span></div><p>{item.dataSource} · {item.licenseReference}</p><p>{item.totalRows} rows · {item.validRows} valid · {item.invalidRows} invalid · {item.duplicateRows} duplicates</p><button type="button" className="quiet-action" onClick={() => void openImport(item.id)}>Open preview and errors</button></article>)}
              {!imports.length && !loading && <p className="admin-empty">No imports have been recorded.</p>}
            </div>
          </article>
        </div>
      )}

      {tab === 'taxonomy' && (
        <div className="catalogue-layout">
          <article className="catalogue-panel">
            <h3>Product categories</h3>
            <form className="catalogue-taxonomy-form" onSubmit={(event) => { event.preventDefault(); void addTaxonomyEntry('categories') }}>
              <label>Category name<input required maxLength={100} value={categoryName} onChange={(event) => setCategoryName(event.target.value)} /></label>
              <label>Parent category<select value={categoryParentId} onChange={(event) => setCategoryParentId(event.target.value)}><option value="">Top-level category</option>{categories.filter((entry) => entry.isActive && !entry.parentId).map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select></label>
              <button type="submit" className="primary-cta dark" disabled={saving}>Add category</button>
            </form>
            <div className="catalogue-taxonomy-list">{categories.map((entry) => <div key={entry.id}><span>{entry.parentId ? '↳ ' : ''}{entry.name}</span><small>{entry.isActive ? 'Active' : 'Inactive'} · #{entry.id}</small><span className="catalogue-taxonomy-actions"><button type="button" className="quiet-action" disabled={saving} onClick={() => void editTaxonomyEntry('categories', entry)}>Edit</button><button type="button" className="quiet-action" disabled={saving} onClick={() => void setTaxonomyActive('categories', entry)}>{entry.isActive ? 'Deactivate' : 'Reactivate'}</button></span></div>)}</div>
          </article>
          <article className="catalogue-panel">
            <h3>Dosage forms</h3>
            <form className="catalogue-taxonomy-form" onSubmit={(event) => { event.preventDefault(); void addTaxonomyEntry('dosage-forms') }}>
              <label>Dosage-form name<input required maxLength={100} value={dosageFormName} onChange={(event) => setDosageFormName(event.target.value)} /></label>
              <label>Parent form<select value={dosageFormParentId} onChange={(event) => setDosageFormParentId(event.target.value)}><option value="">Top-level dosage form</option>{dosageForms.filter((entry) => entry.isActive && !entry.parentId).map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select></label>
              <button type="submit" className="primary-cta dark" disabled={saving}>Add dosage form</button>
            </form>
            <div className="catalogue-taxonomy-list">{dosageForms.map((entry) => <div key={entry.id}><span>{entry.parentId ? '↳ ' : ''}{entry.name}</span><small>{entry.isActive ? 'Active' : 'Inactive'} · #{entry.id}</small><span className="catalogue-taxonomy-actions"><button type="button" className="quiet-action" disabled={saving} onClick={() => void editTaxonomyEntry('dosage-forms', entry)}>Edit</button><button type="button" className="quiet-action" disabled={saving} onClick={() => void setTaxonomyActive('dosage-forms', entry)}>{entry.isActive ? 'Deactivate' : 'Reactivate'}</button></span></div>)}</div>
          </article>
        </div>
      )}

      {tab === 'audit' && (
        <article className="catalogue-panel">
          <h3>Catalogue audit history</h3>
          <div className="catalogue-record-list">
            {audit.map((entry) => <article className="catalogue-record" key={entry.id}><div className="admin-record-heading"><h4>{entry.action.replaceAll('_', ' ')}</h4><time>{new Date(entry.createdAt).toLocaleString()}</time></div><p>{entry.entityType} #{entry.entityId ?? '—'} · {JSON.stringify(entry.details)}</p></article>)}
            {!audit.length && !loading && <p className="admin-empty">No catalogue audit events have been recorded.</p>}
          </div>
        </article>
      )}
    </section>
  )
}

function AdminDevelopmentPreview({ screen: initialScreen }: { screen: 'a01' | 'a02' | 'a03' | 'a04' | 'a05' }) {
  const [activeScreen, setActiveScreen] = useState(initialScreen)
  const [records, setRecords] = useState<AdminPharmacy[]>(() => [
    {
      id: 8801,
      name: 'Greenleaf Community Pharmacy',
      email: 'greenleaf.owner@example.test',
      phone: '+91 90000 21001',
      address: '14 Lake Road',
      city: 'Chennai',
      state: 'Tamil Nadu',
      approvalStatus: 'pending',
      rejectionReason: null,
      registrationNumber: 'REG-DEMO-2401',
      licenseNumber: 'DL-DEMO-1142',
      licenseExpiryDate: '2027-12-31',
      authorizedPharmacistName: 'Malar Krishnan',
      authorizedPharmacistRegistration: 'PH-DEMO-0712',
      evidenceMimeType: 'application/pdf',
      evidenceFileSize: 248_120,
      evidenceScanStatus: 'clean',
      evidenceScannedAt: developmentPreviewDate(52),
      verificationSubmitted: true,
      evidenceAvailable: true,
      approvalEligible: true,
      approvalBlocker: null,
      submittedAt: developmentPreviewDate(85),
    },
    {
      id: 8802,
      name: 'Sunrise Rural Pharmacy',
      email: 'sunrise.owner@example.test',
      phone: '+91 90000 21002',
      address: '2 Market Street',
      city: 'Vellore',
      state: 'Tamil Nadu',
      approvalStatus: 'pending',
      rejectionReason: null,
      registrationNumber: null,
      licenseNumber: 'DL-DEMO-2210',
      licenseExpiryDate: '2027-06-30',
      authorizedPharmacistName: 'Ravi Demo',
      authorizedPharmacistRegistration: null,
      evidenceMimeType: null,
      evidenceFileSize: null,
      evidenceScanStatus: null,
      evidenceScannedAt: null,
      verificationSubmitted: true,
      evidenceAvailable: false,
      approvalEligible: false,
      approvalBlocker: 'Required registration details and scanned evidence are missing.',
      submittedAt: developmentPreviewDate(1440),
    },
  ])
  const [selectedId, setSelectedId] = useState(8801)
  const [reason, setReason] = useState('')
  const [message, setMessage] = useState('')
  const [audit, setAudit] = useState<AdminAuditEvent[]>([
    { id: 1, action: 'admin_login', entityType: 'admin', pharmacyId: null, pharmacyName: null, actorName: 'Preview Administrator', createdAt: developmentPreviewDate(15) },
    { id: 2, action: 'pharmacy_verification_submitted', entityType: 'pharmacy', pharmacyId: 8801, pharmacyName: 'Greenleaf Community Pharmacy', actorName: 'Preview Owner', createdAt: developmentPreviewDate(85) },
    { id: 3, action: 'pharmacy_evidence_viewed', entityType: 'pharmacy', pharmacyId: 8801, pharmacyName: 'Greenleaf Community Pharmacy', actorName: 'Preview Administrator', createdAt: developmentPreviewDate(50) },
  ])
  const selected = records.find(({ id }) => id === selectedId) ?? null
  const nav: Array<{ id: 'a01' | 'a02' | 'a03' | 'a04' | 'a05'; label: string }> = [
    { id: 'a01', label: 'Dashboard' },
    { id: 'a02', label: 'Review queue' },
    { id: 'a03', label: 'Application review' },
    { id: 'a04', label: 'Pharmacies' },
    { id: 'a05', label: 'Audit history' },
  ]
  const decidePreview = (decision: 'approved' | 'rejected') => {
    if (!selected) return
    if (decision === 'approved' && !selected.approvalEligible) return
    if (decision === 'rejected' && reason.trim().length < 3) {
      setMessage('Add a short reason before recording a rejection.')
      return
    }
    const now = new Date().toISOString()
    const updated = records.map((item) => item.id === selected.id
      ? { ...item, approvalStatus: decision, rejectionReason: decision === 'rejected' ? reason.trim() : null }
      : item)
    setRecords(updated)
    setAudit((events) => [{
      id: Math.max(0, ...events.map(({ id }) => id)) + 1,
      action: `pharmacy_${decision}`,
      entityType: 'pharmacy',
      pharmacyId: selected.id,
      pharmacyName: selected.name,
      actorName: 'Preview Administrator',
      createdAt: now,
    }, ...events])
    setMessage(`Sample interaction only: ${decision} recorded in local preview state.`)
    setReason('')
  }
  const activeTitle = nav.find(({ id }) => id === activeScreen)?.label ?? 'Dashboard'

  return (
    <main className="admin-page admin-preview-page">
      <header className="admin-header"><div className="admin-brand"><div className="brand-mark">P+</div><div><h1>Administration</h1><p>Verified marketplace operations</p></div></div><span className="dev-preview-badge">Local preview · illustrative data only</span></header>
      <nav className="admin-nav" aria-label="Admin screen previews">
        {nav.map(({ id, label }) => <button type="button" className={activeScreen === id ? 'active' : ''} key={id} onClick={() => { setActiveScreen(id); setMessage('') }}>{label}</button>)}
      </nav>
      {message && <p className="admin-notice" role="status">{message}</p>}

      {activeScreen === 'a01' && <section className="admin-content"><div className="admin-title-row"><div><span className="admin-eyebrow">A01 · Overview</span><h2>Marketplace dashboard</h2><p>These figures are intentionally illustrative and are not live account data.</p></div></div>
        <div className="admin-stats"><article><span>Review queue</span><strong>{records.filter(({ approvalStatus }) => approvalStatus === 'pending').length}</strong><small>Local preview records</small></article><article><span>Approved pharmacies</span><strong>{records.filter(({ approvalStatus }) => approvalStatus === 'approved').length}</strong><small>Sample status</small></article><article><span>Pharmacy records</span><strong>{records.length}</strong><small>Isolated mock data</small></article><article><span>Audit events</span><strong>{audit.length}</strong><small>Preview interactions</small></article></div>
        <div className="admin-grid"><article><h3>Review activity</h3><p className="admin-data-row"><strong>Pending evidence review</strong><span>2 sample applications</span></p><p className="admin-data-row"><strong>Scanner status</strong><span>Preview only · not connected</span></p></article><article><h3>Recent activity</h3>{audit.slice(0, 3).map((event) => <p className="admin-data-row" key={event.id}><strong>{event.action.replaceAll('_', ' ')}</strong><span>{event.pharmacyName || 'Admin access'}</span></p>)}</article></div>
      </section>}

      {activeScreen === 'a02' && <section className="admin-content"><div className="admin-title-row"><div><span className="admin-eyebrow">A02 · Queue</span><h2>Pharmacy applications</h2><p>Open a sample application to inspect its supported verification state.</p></div></div><div className="admin-record-list">{records.map((item) => <article className="admin-record" key={item.id}><div><div className="admin-record-heading"><h3>{item.name}</h3><span className={`admin-status-pill ${item.approvalStatus}`}>{item.approvalStatus}</span></div><p>{item.city}, {item.state} · submitted {new Date(item.submittedAt || '').toLocaleDateString()}</p><p>{item.approvalEligible ? 'Current license and scanned evidence available' : 'Incomplete evidence · approval blocked'}</p></div><button type="button" className="primary-cta dark" onClick={() => { setSelectedId(item.id); setActiveScreen('a03') }}>Open review</button></article>)}</div></section>}

      {activeScreen === 'a03' && <section className="admin-content"><div className="admin-title-row"><div><span className="admin-eyebrow">A03 · Secure review</span><h2>Application review</h2><p>Sample decision interactions update only this browser preview.</p></div><label className="admin-filter">Select sample<select value={selectedId} onChange={(event) => setSelectedId(Number(event.target.value))}>{records.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label></div>
        {selected && <div className="admin-review-layout"><article className="admin-detail-card"><div className="admin-record-heading"><h3>{selected.name}</h3><span className={`admin-status-pill ${selected.approvalStatus}`}>{selected.approvalStatus}</span></div><dl className="admin-detail-list"><div><dt>Registration</dt><dd>{selected.registrationNumber || 'Not provided'}</dd></div><div><dt>Drug license</dt><dd>{selected.licenseNumber || 'Not provided'}</dd></div><div><dt>License expiry</dt><dd>{selected.licenseExpiryDate || 'Not provided'}</dd></div><div><dt>Authorized pharmacist</dt><dd>{selected.authorizedPharmacistName || 'Not provided'} · {selected.authorizedPharmacistRegistration || 'registration missing'}</dd></div><div><dt>Evidence</dt><dd>{selected.evidenceAvailable ? 'Encrypted storage · clean scan (illustrative)' : 'No verified document'}</dd></div></dl><p className="admin-blocker"><ShieldCheck className="icon" />Evidence file access is disabled in this mock preview. No document is provided.</p>{!selected.approvalEligible && <p className="admin-blocker">{selected.approvalBlocker}</p>}</article><article className="admin-decision-card"><h3>Record decision</h3><p>Approval is guarded by eligibility. Rejection needs a reason.</p><label>Decision note<textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} placeholder="Required for rejection" /></label><div className="admin-decision-actions"><button type="button" className="primary-cta dark" disabled={!selected.approvalEligible || selected.approvalStatus === 'approved'} onClick={() => decidePreview('approved')}>Approve sample</button><button type="button" className="quiet-action danger-action" disabled={selected.approvalStatus === 'rejected'} onClick={() => decidePreview('rejected')}>Reject sample</button></div></article></div>}
      </section>}

      {activeScreen === 'a04' && <section className="admin-content"><div className="admin-title-row"><div><span className="admin-eyebrow">A04 · Directory</span><h2>Pharmacy directory</h2><p>Names and statuses are local sample records, not production data.</p></div></div><div className="admin-record-list">{records.map((item) => <article className="admin-record" key={item.id}><div><div className="admin-record-heading"><h3>{item.name}</h3><span className={`admin-status-pill ${item.approvalStatus}`}>{item.approvalStatus}</span></div><p>{item.address} · {item.city}, {item.state}</p><p>{item.email} · {item.phone}</p></div><button type="button" className="quiet-action" onClick={() => { setSelectedId(item.id); setActiveScreen('a03') }}>View review</button></article>)}</div></section>}

      {activeScreen === 'a05' && <section className="admin-content"><div className="admin-title-row"><div><span className="admin-eyebrow">A05 · Audit</span><h2>Audit history</h2><p>Only sample events generated in this preview are shown.</p></div></div><div className="admin-audit-list">{audit.map((event) => <article className="admin-audit-event" key={event.id}><span className="admin-audit-icon"><ShieldCheck className="icon" /></span><div><h3>{event.action.replaceAll('_', ' ')}</h3><p>{event.pharmacyName || 'Administrator access'} · {event.actorName}</p></div><time>{new Date(event.createdAt).toLocaleString()}</time></article>)}</div></section>}
      <footer className="admin-preview-footer"><strong>{activeTitle}</strong> · No API calls, account changes, or database records are created by this preview.</footer>
    </main>
  )
}

function DashboardPage({
  ownerSession,
  onCatalogChange,
  onPharmacyNameChange,
  onSignOut,
  nativePush,
}: {
  ownerSession: OwnerSession
  onCatalogChange: () => void
  onPharmacyNameChange: (name: string) => void
  onSignOut: () => void
  nativePush: ReturnType<typeof useNativePushNotifications>
}) {
  const { section, orderId, orderView, enquiryId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const shouldReduceMotion = useReducedMotion()
  const isOwner = ownerSession.user.role === 'pharmacy_owner'
  const isPharmacyUser = isOwner || ownerSession.user.role === 'pharmacy_staff'
  const staffHomeSection = ownerSession.user.staffRole === 'inventory'
    ? 'medicines'
    : ownerSession.user.staffRole === 'pharmacist' ? 'prescriptions' : 'pos'
  const defaultSection = isOwner ? 'home' : staffHomeSection
  const activeSection = orderId ? 'orders' : enquiryId ? 'medicine-enquiries' : section ?? defaultSection
  const [subscriptionStatus, setSubscriptionStatus] = useState<OwnerSubscriptionStatus | null>(null)
  const [subscriptionStatusLoading, setSubscriptionStatusLoading] = useState(isPharmacyUser)
  const [subscriptionStatusError, setSubscriptionStatusError] = useState('')
  const refreshSubscriptionStatus = useCallback(async () => {
    if (!isPharmacyUser) return
    try {
      const response = await ownerApiFetch('/api/owner/subscription', ownerSession.token)
      const result = await response.json() as OwnerSubscriptionStatus & { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not load subscription status.')
      setSubscriptionStatus(result)
      setSubscriptionStatusError('')
    } catch (requestError) {
      setSubscriptionStatus(null)
      setSubscriptionStatusError(requestError instanceof Error
        ? requestError.message
        : 'Could not load subscription status.')
    } finally {
      setSubscriptionStatusLoading(false)
    }
  }, [isPharmacyUser, ownerSession.token])
  useEffect(() => {
    if (!isPharmacyUser) return
    // oxlint-disable-next-line react/set-state-in-effect
    void refreshSubscriptionStatus()
    const interval = window.setInterval(() => void refreshSubscriptionStatus(), 60_000)
    return () => window.clearInterval(interval)
  }, [isPharmacyUser, refreshSubscriptionStatus])
  const visibleSidebarItems = isOwner
    ? sidebarItems
    : sidebarItems.filter(({ label }) => {
      if (ownerSession.user.staffRole === 'cashier') return label === 'POS'
      if (ownerSession.user.staffRole === 'inventory') return ['Inventory', 'Suppliers', 'Purchases', 'Stock alerts'].includes(label)
      return ['POS', 'Prescriptions', 'Medicine enquiries'].includes(label)
    })
  const accessibleSections = new Set([
    ...visibleSidebarItems.map(({ section: itemSection }) => itemSection),
    ...(isOwner ? ['invoices'] : []),
  ])
  const moreWorkspaceItems: OwnerMoreEntry[] = [
    {
      label: 'Business settings',
      description: 'Delivery, pickup and payment settings',
      icon: Settings,
      links: [{ label: 'Open settings', section: 'settings' }],
    },
    {
      label: 'Subscription',
      description: '₹499 per 30 days · renewal and access status',
      icon: CreditCard,
      links: [{ label: 'Manage subscription', section: 'subscription' }],
    },
    {
      label: 'Verification',
      description: 'Licensing and approval status',
      icon: ShieldCheck,
      links: [{ label: 'Open verification', section: 'verification' }],
    },
    {
      label: 'Suppliers & purchasing',
      description: 'Purchase orders and receipts',
      icon: Package,
      links: [
        { label: 'Suppliers', section: 'suppliers' },
        { label: 'Purchasing', section: 'purchases' },
      ],
    },
    {
      label: 'Finance & sales',
      description: 'Reports and invoices',
      icon: ClipboardList,
      links: [
        { label: 'Finance', section: 'finance' },
        { label: 'Invoices', section: 'invoices' },
      ],
    },
    {
      label: 'Discount campaigns',
      description: 'Manage store offers',
      icon: Tag,
      links: [{ label: 'Open discounts', section: 'discounts' }],
    },
    {
      label: 'Staff permissions',
      description: 'Pharmacy-scoped roles',
      icon: Users,
      links: [{ label: 'Open staff', section: 'staff' }],
    },
    {
      label: 'Customer enquiries',
      description: 'Reply to questions',
      icon: MessageCircle,
      links: [{ label: 'Open enquiries', section: 'medicine-enquiries' }],
    },
    {
      label: 'Prescription review',
      description: 'Verified pharmacist access',
      icon: ClipboardList,
      links: [{ label: 'Open prescriptions', section: 'prescriptions' }],
    },
  ].filter((entry) => entry.links.every(({ section: itemSection }) => accessibleSections.has(itemSection)))
  const { unreadCount: notificationCount, error: notificationError } = useUnreadNotificationCount(
    '/api/owner/notifications',
    ownerSession.token,
    ownerApiFetch,
    isOwner && subscriptionStatus?.active === true,
  )
  const [verificationData, setVerificationData] = useState<OwnerVerificationData | null>(null)
  const [verificationStatusError, setVerificationStatusError] = useState('')
  const [verificationPromptDeferred, setVerificationPromptDeferred] = useState(false)
  const loadVerificationStatus = useCallback(async () => {
    try {
      const response = await ownerApiFetch('/api/owner/pharmacy/verification', ownerSession.token)
      const result = await response.json() as OwnerVerificationData & { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not load pharmacy verification status.')
      setVerificationData(result)
      setVerificationStatusError('')
      return true
    } catch (requestError) {
      setVerificationStatusError(requestError instanceof Error
        ? requestError.message
        : 'Could not load pharmacy verification status.')
      return false
    }
  }, [ownerSession.token])
  useRetryingPolling(
    loadVerificationStatus,
    isOwner && subscriptionStatus?.active === true &&
      verificationData?.pharmacy.approvalStatus !== 'approved',
  )
  const verificationPromptOpen = isOwner && subscriptionStatus?.active === true &&
    verificationData !== null &&
    verificationData.pharmacy.approvalStatus !== 'approved' &&
    !verificationPromptDeferred
  const [fontScale, setFontScale] = useState(() => {
    const stored = localStorage.getItem(`pharma-plus-owner-font-${ownerSession.user.id}`)
    if (stored === null) return 1
    const saved = Number(stored)
    if (!Number.isFinite(saved) || saved < 0.9 || saved > 1.2) return 1
    return saved < 0.95 ? 0.9 : saved < 1.05 ? 1 : 1.1
  })
  const [appearance, setAppearance] = useState<OwnerAppearance>(() => {
    const saved = localStorage.getItem(`pharma-plus-owner-appearance-${ownerSession.user.id}`)
    return saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'system'
  })
  const updateOwnerTextScale = (nextScale: number) => {
    setFontScale(nextScale)
    localStorage.setItem(`pharma-plus-owner-font-${ownerSession.user.id}`, String(nextScale))
  }
  const updateOwnerAppearance = (nextAppearance: OwnerAppearance) => {
    setAppearance(nextAppearance)
    localStorage.setItem(`pharma-plus-owner-appearance-${ownerSession.user.id}`, nextAppearance)
  }

  useEffect(() => {
    const root = document.documentElement
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const updateTheme = () => {
      root.dataset.ownerTheme = appearance === 'system'
        ? media.matches ? 'dark' : 'light'
        : appearance
    }
    updateTheme()
    media.addEventListener('change', updateTheme)
    return () => {
      media.removeEventListener('change', updateTheme)
      delete root.dataset.ownerTheme
    }
  }, [appearance])
  const sectionTitles: Record<string, string> = {
    home: `Welcome, ${ownerSession.user.fullName}`,
    orders: 'Orders',
    pos: 'Walk-in point of sale',
    settings: 'Business settings',
    more: 'Pharmacy workspace',
    finance: 'Finance & sales',
    invoices: 'Invoices',
    discounts: 'Discount campaigns',
    prescriptions: 'Prescription review',
    'medicine-enquiries': 'Medicine enquiries',
    notifications: 'Notifications',
    medicines: 'Inventory',
    suppliers: 'Suppliers',
    purchases: 'Purchase orders',
    delivery: 'Delivery',
    verification: 'Pharmacy verification',
    'application-status': 'Application status',
    alerts: 'Inventory alerts',
    staff: 'Staff and permissions',
    subscription: 'Subscription',
  }
  const purchasePageView = activeSection === 'purchases' ? new URLSearchParams(location.search).get('view') : null
  const medicinePageView = activeSection === 'medicines' ? new URLSearchParams(location.search).get('view') : null
  const staffPageView = activeSection === 'staff' ? new URLSearchParams(location.search).get('view') : null
  const alertsPreview = import.meta.env.DEV && new URLSearchParams(location.search).get('preview') === 'demo'
  const requestedAlertsPreviewState = new URLSearchParams(location.search).get('state')
  const alertsPreviewState: 'populated' | 'empty' | 'loading' | 'error' =
    requestedAlertsPreviewState === 'empty' || requestedAlertsPreviewState === 'loading' || requestedAlertsPreviewState === 'error'
      ? requestedAlertsPreviewState
      : 'populated'
  const dashboardHeaderTitle = orderView === 'progress'
    ? 'Order fulfillment'
    : activeSection === 'staff' && staffPageView === 'new'
    ? 'Add staff member'
    : activeSection === 'medicines' && medicinePageView === 'edit'
      ? 'Edit medicine'
    : activeSection === 'medicines' && medicinePageView === 'adjustment'
      ? 'Inventory adjustment'
    : activeSection === 'medicine-enquiries' && enquiryId
      ? 'Customer enquiry'
      : activeSection === 'purchases' && purchasePageView === 'receipt'
        ? 'Receive purchase stock'
        : activeSection === 'purchases' && purchasePageView === 'form'
          ? 'New purchase order'
          : activeSection === 'purchases' && purchasePageView === 'detail'
            ? 'Purchase order review'
            : sectionTitles[activeSection] ?? 'Pharmacy'
  const dashboardHeaderSubtitle = orderView === 'progress'
    ? 'Recorded order history and the next permitted fulfillment step.'
    : activeSection === 'home'
    ? 'Your pharmacy workspace and live inventory overview.'
    : activeSection === 'medicines' && medicinePageView === 'edit'
      ? 'Edit catalog details; use batch tools for stock changes.'
    : activeSection === 'medicines' && medicinePageView === 'adjustment'
      ? 'Record a reasoned batch adjustment or physical stock count.'
    : activeSection === 'subscription'
      ? '₹499 per 30 days · manual payment review and access dates.'
    : activeSection === 'medicines'
      ? 'Medicines, stock and expiry for this pharmacy.'
    : activeSection === 'staff' && staffPageView === 'new'
      ? 'Create a pharmacy-scoped staff account.'
      : activeSection === 'medicine-enquiries' && enquiryId
        ? 'Private conversation with a customer.'
        : activeSection === 'purchases' && purchasePageView === 'receipt'
          ? 'Receive approved quantities into traceable pharmacy stock.'
          : `Manage your pharmacy ${activeSection} at a glance.`
  const canGoBack = Boolean(orderId || enquiryId || activeSection !== defaultSection)
  const goBack = () => {
    if (!canGoBack) return
    const historyState = window.history.state
    if (
      historyState && typeof historyState === 'object' &&
      'idx' in historyState && typeof historyState.idx === 'number' && historyState.idx > 0
    ) {
      navigate(-1)
      return
    }
    const fallbackSection = defaultSection === 'home' ? '/dashboard' : `/dashboard/${defaultSection}`
    navigate(orderId ? '/dashboard/orders' : enquiryId ? '/dashboard/medicine-enquiries' : fallbackSection)
  }

  useEffect(() => {
    if (!isOwner && !section && !enquiryId) navigate(`/dashboard/${defaultSection}`, { replace: true })
  }, [defaultSection, enquiryId, isOwner, navigate, section])

  if (isPharmacyUser && subscriptionStatusLoading) {
    return <main className="owner-subscription-loading" role="status">Loading subscription status…</main>
  }
  if (isPharmacyUser && !subscriptionStatus) {
    return (
      <main className="owner-subscription-loading">
        <p role="alert">{subscriptionStatusError || 'Could not verify subscription access.'}</p>
        <button type="button" className="quiet-action" onClick={() => void refreshSubscriptionStatus()}>Try again</button>
        <button type="button" className="owner-subscription-signout" onClick={onSignOut}><LogOut aria-hidden="true" /> Sign out</button>
      </main>
    )
  }
  if (isPharmacyUser && subscriptionStatus && !subscriptionStatus.active) {
    if (isOwner && activeSection === 'notifications') {
      return (
        <div className="owner-subscription-gate owner-subscription-notifications-gate">
          <header className="owner-subscription-notifications-header">
            <button type="button" className="owner-subscription-notifications-back" onClick={() => navigate('/dashboard/subscription')}>
              <ArrowLeft aria-hidden="true" /> Back to subscription
            </button>
            <h1>Notifications</h1>
          </header>
          <OrderNotificationsPage session={ownerSession} isOwner nativePush={nativePush} />
        </div>
      )
    }
    return (
      <main className="owner-subscription-gate">
        <PharmacySubscriptionPage
          session={ownerSession}
          subscription={subscriptionStatus}
          onRefresh={refreshSubscriptionStatus}
          onSignOut={onSignOut}
          isFrozen
        />
      </main>
    )
  }

  const canAccessCurrentSection = activeSection === 'more'
    ? moreWorkspaceItems.length > 0
    : accessibleSections.has(activeSection)
  if (!canAccessCurrentSection) return <Navigate to={`/dashboard/${defaultSection}`} replace />

  return (
    <>
    {!verificationPromptOpen && (
      <ScrollPageHeader
        key={`${location.pathname}${location.search}`}
        title={dashboardHeaderTitle}
        onBack={goBack}
        backDisabled={!canGoBack}
        centerInWorkspace
      />
    )}
    <OwnerApplicationShell
      activeSection={activeSection}
      pageTitle={dashboardHeaderTitle}
      pageSubtitle={dashboardHeaderSubtitle}
      navigation={visibleSidebarItems}
      showMore={moreWorkspaceItems.length > 0}
      showAccountName={activeSection !== 'more'}
      isOwner={isOwner}
      notificationCount={notificationCount}
      fontScale={fontScale}
      pharmacyName={ownerSession.user.pharmacyName ?? 'Pharmacy'}
      fullName={ownerSession.user.fullName}
      onOpenNotifications={() => navigate('/dashboard/notifications')}
      inert={verificationPromptOpen}
    >
      {isOwner && notificationError && <p className="owner-form-error notification-poll-error" role="status">{notificationError}</p>}
      {isOwner && verificationStatusError && (
        <p className="owner-form-error notification-poll-error" role="alert">
          Could not refresh pharmacy verification status: {verificationStatusError}{' '}
          <button type="button" className="quiet-action" onClick={() => void loadVerificationStatus()}>Try again</button>
        </p>
      )}
          <motion.div
            key={activeSection}
            className={`dashboard-route-content${activeSection === 'medicine-enquiries' && enquiryId ? ' o22-screen' : activeSection === 'more' ? ' o23-screen' : ''}`}
            initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
          >
          <Suspense fallback={<p className="inventory-note">Loading pharmacy workspace…</p>}>
          {isOwner && activeSection === 'home' && (
            <PharmacyOverviewScreen
              session={ownerSession}
              notificationCount={notificationCount}
              onOpenNotifications={() => navigate('/dashboard/notifications')}
              onOpenInventory={(filter) => navigate(`/dashboard/medicines${filter ? `?${filter}` : ''}`)}
              onOpenOrders={(filter) => navigate(`/dashboard/orders${filter ? `?${filter}` : ''}`)}
              onOpenFinance={() => navigate('/dashboard/finance')}
              onOpenAlerts={() => navigate('/dashboard/alerts')}
              onOpenVerification={() => navigate('/dashboard/verification')}
              onOpenApplicationStatus={() => navigate('/dashboard/application-status')}
            />
          )}

          {isOwner && activeSection === 'orders' && <PharmacyOrdersScreen token={ownerSession.token} orderId={orderId} orderView={orderView} />}
          {activeSection === 'pos' && <PharmacyPosScreen token={ownerSession.token} />}
          {isOwner && activeSection === 'settings' && <MarketplaceSettingsScreen token={ownerSession.token} onPharmacyNameChange={onPharmacyNameChange} />}
          {isOwner && activeSection === 'finance' && <PharmacyFinanceScreen token={ownerSession.token} view="finance" />}
          {isOwner && activeSection === 'invoices' && <PharmacyFinanceScreen token={ownerSession.token} view="invoices" />}
          {isOwner && activeSection === 'discounts' && <PharmacyFinanceScreen token={ownerSession.token} view="discounts" />}
          {activeSection === 'prescriptions' && <PharmacyPrescriptionScreen token={ownerSession.token} />}
          {(isOwner || ownerSession.user.staffRole === 'pharmacist') && activeSection === 'medicine-enquiries' && <PharmacyMedicineEnquiriesScreen token={ownerSession.token} enquiryId={enquiryId} />}
          {activeSection === 'medicine-enquiries' && !isOwner && ownerSession.user.staffRole !== 'pharmacist' && <Navigate to={`/dashboard/${defaultSection}`} replace />}
          {isOwner && activeSection === 'delivery' && (
            <>
              <MarketplaceSettingsScreen token={ownerSession.token} onPharmacyNameChange={onPharmacyNameChange} />
              <PharmacyOrdersScreen token={ownerSession.token} orderId={orderId} orderView={orderView} />
            </>
          )}
          {isOwner && activeSection === 'notifications' && <OrderNotificationsPage session={ownerSession} isOwner nativePush={nativePush} />}
          {activeSection === 'medicines' && <PharmacyMedicinesScreen onCatalogChange={onCatalogChange} token={ownerSession.token} />}
          {(isOwner || ownerSession.user.staffRole === 'inventory') && activeSection === 'suppliers' && <PharmacySuppliersScreen token={ownerSession.token} />}
          {(isOwner || ownerSession.user.staffRole === 'inventory') && activeSection === 'purchases' && (
            new URLSearchParams(location.search).get('preview') === 'demo'
              ? <DemoPurchasingPreview />
              : <PharmacyPurchaseOrdersScreen token={ownerSession.token} canApprove={isOwner} />
          )}
          {isOwner && activeSection === 'verification' && (
            <PharmacyVerificationScreen
              token={ownerSession.token}
              verificationData={verificationData}
              verificationStatusError={verificationStatusError}
              onRefreshVerificationStatus={loadVerificationStatus}
            />
          )}
          {isOwner && activeSection === 'application-status' && <PharmacyApplicationStatusScreen token={ownerSession.token} />}
          {isOwner && activeSection === 'subscription' && subscriptionStatus && (
            <PharmacySubscriptionPage
              session={ownerSession}
              subscription={subscriptionStatus}
              onRefresh={refreshSubscriptionStatus}
              onSignOut={onSignOut}
              isFrozen={false}
            />
          )}
          {(isOwner || ownerSession.user.staffRole === 'inventory') && activeSection === 'alerts' && (
            <PharmacyAlertsScreen
              token={ownerSession.token}
              previewMode={alertsPreview}
              previewState={alertsPreviewState}
              onOpenInventory={(filter) => navigate(`/dashboard/medicines${filter ? `?${filter}` : ''}`)}
            />
          )}
          {isOwner && activeSection === 'staff' && <StaffManagementScreen token={ownerSession.token} />}
          {activeSection === 'more' && (
            <OwnerMoreWorkspace
              pharmacyName={ownerSession.user.pharmacyName ?? 'Pharmacy'}
              fullName={ownerSession.user.fullName}
              accountLabel={isOwner ? 'Owner account' : `${ownerSession.user.staffRole ?? 'Pharmacy'} staff`}
              entries={moreWorkspaceItems}
              fontScale={fontScale}
              onTextScaleChange={updateOwnerTextScale}
              appearance={appearance}
              onAppearanceChange={updateOwnerAppearance}
              onSignOut={onSignOut}
            />
          )}
          </Suspense>
      </motion.div>
    </OwnerApplicationShell>
    {verificationPromptOpen && (
      <div className="owner-verification-onboarding-backdrop">
        <section
          className="owner-verification-onboarding-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="owner-verification-onboarding-title"
          aria-describedby="owner-verification-onboarding-description"
        >
          <span className="owner-verification-onboarding-icon"><ShieldCheck className="icon" aria-hidden="true" /></span>
          <h2 id="owner-verification-onboarding-title">Complete pharmacy verification</h2>
          <p id="owner-verification-onboarding-description">
            Your pharmacy and any medicines you add will not be shown to customers until an administrator approves your verification.
            {verificationData.application.submittedAt
              ? ' Review your submission and complete any required updates.'
              : ' Please finish and submit the verification so an administrator can review it.'}
          </p>
          <button type="button" autoFocus onClick={() => {
            setVerificationPromptDeferred(true)
            navigate('/dashboard/verification')
          }}>
            OK, complete verification
          </button>
          <button type="button" className="owner-verification-onboarding-later" onClick={() => {
            setVerificationPromptDeferred(true)
          }}>
            Afterwards
          </button>
        </section>
      </div>
    )}
    </>
  )
}

function OwnerMoreWorkspace({
  pharmacyName,
  fullName,
  accountLabel,
  entries,
  fontScale,
  onTextScaleChange,
  appearance,
  onAppearanceChange,
  onSignOut,
}: {
  pharmacyName: string
  fullName: string
  accountLabel: string
  entries: OwnerMoreEntry[]
  fontScale: number
  onTextScaleChange: (value: number) => void
  appearance: OwnerAppearance
  onAppearanceChange: (value: OwnerAppearance) => void
  onSignOut: () => void
}) {
  return (
    <section className="o23-more-screen">
      <header className="o23-more-heading">
        <p className="o23-more-eyebrow">PHARMACY WORKSPACE</p>
        <h1>Pharmacy workspace</h1>
        <p>Business tools and access control</p>
      </header>
      <section className="o23-pharmacy-card" aria-label="Current pharmacy account">
        <span className="o23-pharmacy-icon"><Store aria-hidden="true" /></span>
        <span className="o23-pharmacy-copy"><strong>{pharmacyName}</strong><small>{accountLabel}</small></span>
      </section>
      <section className="o23-profile-preferences" aria-labelledby="o23-profile-heading">
        <div className="o23-profile-heading">
          <span className="o23-profile-icon"><User aria-hidden="true" /></span>
          <span><h2 id="o23-profile-heading">Profile & preferences</h2><small>{fullName}</small></span>
        </div>
        <fieldset className="o23-text-scale">
          <legend>Appearance</legend>
          <div className="o23-text-scale-options">
            {ownerAppearanceOptions.map(({ label, value }) => (
              <button
                type="button"
                key={value}
                className={appearance === value ? 'selected' : ''}
                aria-pressed={appearance === value}
                onClick={() => onAppearanceChange(value)}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className="o23-text-scale">
          <legend>Text size</legend>
          <div className="o23-text-scale-options">
            {ownerTextScaleOptions.map(({ label, value }) => (
              <button
                type="button"
                key={label}
                className={fontScale === value ? 'selected' : ''}
                aria-pressed={fontScale === value}
                onClick={() => onTextScaleChange(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <small>Medium is the default size (100%).</small>
        </fieldset>
      </section>
      <nav className="o23-tools-list" aria-label="Pharmacy business tools">
        {entries.map(({ label, description, icon: Icon, links }) => (
          <article className="o23-tool-item" key={label}>
            <NavLink to={`/dashboard/${links[0].section}`} className="o23-tool-main-link">
              <span className="o23-tool-icon"><Icon aria-hidden="true" /></span>
              <span className="o23-tool-copy">
                <strong>{label}</strong>
                <small>{description}</small>
              </span>
              {links.length === 1 && <ChevronRight className="o23-tool-open-icon" aria-hidden="true" />}
            </NavLink>
            {links.length > 1 && (
              <div className="o23-tool-links">
                {links.slice(1).map((link) => (
                  <NavLink key={link.section} to={`/dashboard/${link.section}`}>{link.label}</NavLink>
                ))}
              </div>
            )}
          </article>
        ))}
      </nav>
      <button type="button" className="o23-sign-out" onClick={onSignOut}>
        <LogOut aria-hidden="true" />
        Sign out
      </button>
    </section>
  )
}

type OwnerSubscriptionStatus = {
  pharmacyId: number
  pharmacyName: string
  validUntil: string | null
  active: boolean
  qrAvailable: boolean
  paymentRequestId: number | null
  paymentRequestStatus: 'pending' | 'approved' | 'rejected' | null
  paymentRequestedAt: string | null
  hasPaymentProof: boolean
}

function PharmacySubscriptionPage({
  session,
  subscription,
  onRefresh,
  onSignOut,
  isFrozen,
}: {
  session: OwnerSession
  subscription: OwnerSubscriptionStatus
  onRefresh: () => Promise<void>
  onSignOut: () => void
  isFrozen: boolean
}) {
  const navigate = useNavigate()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [qrDataUrl, setQrDataUrl] = useState('')
  const [paymentProofFile, setPaymentProofFile] = useState<File | null>(null)
  const [paymentProofPreview, setPaymentProofPreview] = useState('')
  const [loadingQr, setLoadingQr] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const canManage = session.user.role === 'pharmacy_owner'
  const paymentPending = subscription.paymentRequestStatus === 'pending'
  const paymentPendingWithoutProof = paymentPending && !subscription.hasPaymentProof

  useEffect(() => () => {
    if (paymentProofPreview) URL.revokeObjectURL(paymentProofPreview)
  }, [paymentProofPreview])

  const openPayment = async () => {
    setError('')
    setPaymentProofFile(null)
    setPaymentProofPreview('')
    if (!subscription.qrAvailable) {
      setError('Payment setup is not ready yet. Please contact support or try again later.')
      return
    }
    setLoadingQr(true)
    try {
      const response = await ownerApiFetch('/api/owner/subscription/qr', session.token)
      const result = await response.json() as { dataUrl?: string; error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not load the payment QR.')
      if (!result.dataUrl) throw new Error('The payment QR is not available.')
      setQrDataUrl(result.dataUrl)
      setDialogOpen(true)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not load the payment QR.')
    } finally {
      setLoadingQr(false)
    }
  }
  const submitPaymentRequest = async () => {
    if (!paymentProofFile) {
      setError('Upload a screenshot of the successful UPI payment to continue.')
      return
    }
    setSubmitting(true)
    setError('')
    setMessage('')
    try {
      const body = new FormData()
      body.append('file', paymentProofFile)
      const response = await ownerApiFetch('/api/owner/subscription/payment-request', session.token, {
        method: 'POST',
        body,
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not send the payment request.')
      setDialogOpen(false)
      setPaymentProofFile(null)
      setPaymentProofPreview('')
      setMessage('Payment request sent. Your workspace will resume after an administrator confirms payment.')
      await onRefresh()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not send the payment request.')
    } finally {
      setSubmitting(false)
    }
  }
  const validUntilLabel = subscription.validUntil
    ? new Date(`${subscription.validUntil}T00:00:00`).toLocaleDateString()
    : 'No active subscription'

  return (
    <section className={`owner-subscription-page${isFrozen ? ' frozen' : ''}`} aria-labelledby="owner-subscription-title">
      <header className="owner-subscription-header">
        <span className="owner-subscription-mark" aria-hidden="true"><CreditCard /></span>
        <div><p>PHARMA PLUS · PHARMACY PLAN</p><h1 id="owner-subscription-title">Subscription</h1><span>{subscription.pharmacyName}</span></div>
        {isFrozen && (
          <button type="button" className="owner-subscription-notifications" onClick={() => navigate('/dashboard/notifications')}>
            <BellRing aria-hidden="true" /> Notifications
          </button>
        )}
        <button type="button" className="owner-subscription-signout" onClick={onSignOut}><LogOut aria-hidden="true" /> Sign out</button>
      </header>
      {error && <p className="owner-subscription-alert error" role="alert">{error}</p>}
      {message && <p className="owner-subscription-alert success" role="status">{message}</p>}
      {isFrozen && (
        <section className="owner-subscription-paused" role="status">
          <strong>Workspace paused</strong>
          <p>{subscription.validUntil
            ? `Your 30-day access period ended on ${validUntilLabel}. Submit a renewal request to restore your workspace.`
            : 'No subscription has been granted yet. Your 30-day access period will start on the date an administrator grants access.'} Your medicines, orders, stock and account details remain saved.</p>
        </section>
      )}
      <div className="owner-subscription-grid">
        <section className="owner-subscription-plan">
          <span className={`owner-subscription-status ${subscription.active ? 'active' : 'paused'}`}>
            <span aria-hidden="true" />{subscription.active ? 'Subscription active' : 'Subscription required'}
          </span>
          <h2>Pharmacy workspace plan</h2>
          <p className="owner-subscription-price"><strong>₹499</strong><span> / 30 days</span></p>
          <p className="owner-subscription-description">Keep your pharmacy workspace available and your eligible medicines visible to customers.</p>
          <p className="owner-subscription-duration-note">Each subscription lasts 30 days from the date an administrator grants access. The expiry date below is calculated from that grant date.</p>
          <ul>
            <li><CircleCheck aria-hidden="true" /> Pharmacy workspace and saved business records</li>
            <li><CircleCheck aria-hidden="true" /> Customer-facing medicine listings while access is active</li>
            <li><CircleCheck aria-hidden="true" /> Human-reviewed payment confirmation and 30-day access</li>
          </ul>
          <div className="owner-subscription-renewal">
            <span>{subscription.active ? '30-day access through' : 'Access status'}</span>
            <strong>{validUntilLabel}</strong>
          </div>
          {paymentPending && !paymentPendingWithoutProof ? (
            <p className="owner-subscription-pending"><Clock3 aria-hidden="true" /> Payment submitted for review{subscription.paymentRequestedAt ? ` on ${new Date(subscription.paymentRequestedAt).toLocaleDateString()}` : ''}. We’ll restore access after confirmation.</p>
          ) : (
            <button
              type="button"
              className="owner-subscription-buy"
              disabled={!canManage || !subscription.qrAvailable || loadingQr}
              onClick={() => void openPayment()}
            >
              {loadingQr
                ? 'Loading payment QR…'
                : paymentPendingWithoutProof
                  ? 'Upload payment screenshot'
                  : subscription.active ? 'Renew subscription' : 'Ready to buy · ₹499'}
            </button>
          )}
          {!canManage && <small className="owner-subscription-owner-note">Ask the pharmacy owner to complete or renew the subscription.</small>}
          {!subscription.qrAvailable && <small className="owner-subscription-owner-note">Payment instructions are being set up. Please try again later.</small>}
        </section>
        <aside className="owner-subscription-steps">
          <h2>How renewal works</h2>
          <ol>
            <li><span>1</span><div><strong>Scan the secure QR</strong><p>Pay ₹499 for 30 days using your UPI app.</p></div></li>
            <li><span>2</span><div><strong>Tell us you’ve paid</strong><p>Submit a payment review request from this screen.</p></div></li>
            <li><span>3</span><div><strong>Admin confirms access</strong><p>Your 30-day period starts on the grant date; its expiry is shown here.</p></div></li>
          </ol>
          <p className="owner-subscription-manual-note">Payments are reviewed manually. This page does not store payment credentials or charge automatically.</p>
        </aside>
      </div>
      {dialogOpen && (
        <div className="owner-subscription-dialog-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !submitting) setDialogOpen(false)
        }}>
          <section className="owner-subscription-dialog" role="dialog" aria-modal="true" aria-labelledby="owner-subscription-dialog-title">
            <button type="button" className="owner-subscription-dialog-close" aria-label="Close payment details" onClick={() => setDialogOpen(false)} disabled={submitting}>×</button>
            <p className="owner-subscription-eyebrow">SECURE PAYMENT</p>
            <h2 id="owner-subscription-dialog-title">{paymentPendingWithoutProof ? 'Add payment screenshot' : 'Pay ₹499 for 30 days'}</h2>
            <p className="owner-subscription-dialog-intro">Pay with any UPI app. After payment, upload the successful transaction screenshot so an admin can verify it.</p>
            <div className="owner-subscription-payment-grid">
              <section className="owner-subscription-payment-step">
                <h3><span>1</span> Pay using any UPI app</h3>
                <img className="owner-subscription-qr" src={qrDataUrl} alt="Subscription payment QR code" />
                <p className="owner-subscription-payment-note">Verify the ₹499 amount and recipient in your UPI app. You may use a different UPI app to pay.</p>
              </section>
              <section className="owner-subscription-payment-step">
                <h3><span>2</span> Upload payment screenshot</h3>
                <p className="owner-subscription-payment-note">Choose the success or receipt screen that shows the payment details. The screenshot will be visible only to administrators.</p>
                <label className="owner-subscription-proof-upload" htmlFor="owner-subscription-payment-proof">
                  <span>{paymentProofFile ? 'Choose a different screenshot' : 'Choose payment screenshot'}</span>
                  <small>PNG, JPG, or WebP · up to 2 MB</small>
                  <input
                    id="owner-subscription-payment-proof"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={submitting}
                    onChange={(event) => {
                      const file = event.currentTarget.files?.[0] ?? null
                      if (file && file.size > 2 * 1024 * 1024) {
                        setError('Payment screenshots must be 2 MB or smaller.')
                        setPaymentProofFile(null)
                        setPaymentProofPreview('')
                        event.currentTarget.value = ''
                        return
                      }
                      if (file && !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
                        setError('Choose a PNG, JPG, or WebP screenshot.')
                        setPaymentProofFile(null)
                        setPaymentProofPreview('')
                        event.currentTarget.value = ''
                        return
                      }
                      setError('')
                      setPaymentProofFile(file)
                      setPaymentProofPreview(file ? URL.createObjectURL(file) : '')
                    }}
                  />
                </label>
                {paymentProofPreview && paymentProofFile && (
                  <div className="owner-subscription-proof-preview">
                    <img src={paymentProofPreview} alt="Selected payment screenshot preview" />
                    <span>{paymentProofFile.name}</span>
                  </div>
                )}
                <button
                  type="button"
                  className="owner-subscription-buy"
                  disabled={submitting || !paymentProofFile}
                  onClick={() => void submitPaymentRequest()}
                >
                  {submitting ? 'Sending for review…' : 'Submit payment for review'}
                </button>
              </section>
            </div>
          </section>
        </div>
      )}
    </section>
  )
}

function financeDateKey(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function financeRangeDates(range: 'today' | 'week' | 'month') {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const from = new Date(today)
  if (range === 'week') from.setDate(from.getDate() - ((from.getDay() + 6) % 7))
  if (range === 'month') from.setDate(1)
  return { from: financeDateKey(from), to: financeDateKey(today) }
}

function campaignDateToIso(value: string, endOfDay = false) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const date = new Date(`${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}`)
  if (Number.isNaN(date.getTime()) || financeDateKey(date) !== value) return null
  return date.toISOString()
}

function campaignDateInput(value: string | null) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : financeDateKey(date)
}

function safeFinanceDate(value: string | null) {
  if (!value) return 'Not available'
  const datePart = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? value
    : value.match(/^(\d{4}-\d{2}-\d{2})/)?.[1] ?? ''
  if (!datePart) return 'Not available'
  const date = new Date(`${datePart}T00:00:00`)
  if (Number.isNaN(date.getTime()) || financeDateKey(date) !== datePart) return 'Not available'
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

function safeFinanceTimestamp(value: string | null) {
  if (!value) return 'Date unavailable'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
}

function emptyDiscountForm() {
  return {
    code: '',
    campaignName: '',
    description: '',
    discountType: 'percentage' as 'percentage' | 'fixed',
    discountValue: '',
    minimumOrder: '0',
    startsAt: '',
    expiresAt: '',
    medicineIds: [] as number[],
    appliesToAllMedicines: false,
    isActive: true,
  }
}

function PharmacyFinanceScreen({
  token,
  view,
  apiFetch = ownerApiFetch,
}: {
  token: string
  view: 'finance' | 'invoices' | 'discounts'
  apiFetch?: typeof ownerApiFetch
}) {
  const navigate = useNavigate()
  const [range, setRange] = useState<'today' | 'week' | 'month'>('week')
  const dateRange = useMemo(() => financeRangeDates(range), [range])
  const period = range === 'month' ? 'week' : 'day'
  const [channel, setChannel] = useState<'all' | 'ONLINE' | 'POS'>('all')
  const [invoiceChannel, setInvoiceChannel] = useState<'all' | 'ONLINE' | 'POS'>('all')
  const [invoiceSearch, setInvoiceSearch] = useState('')
  const [report, setReport] = useState<{
    pharmacy: { id: number; name: string }
    financialDefinition: string
    totals: OwnerFinanceTotals
    series: OwnerFinanceRow[]
  } | null>(null)
  const [invoices, setInvoices] = useState<OwnerInvoice[]>([])
  const [discounts, setDiscounts] = useState<OwnerDiscount[]>([])
  const [medicines, setMedicines] = useState<InventoryRecord[]>([])
  const [selectedInvoice, setSelectedInvoice] = useState<OwnerInvoiceDetails | null>(null)
  const [editingDiscountId, setEditingDiscountId] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [discountForm, setDiscountForm] = useState(emptyDiscountForm)
  const loadRequestId = useRef(0)

  const loadFinance = useCallback(async () => {
    const requestId = ++loadRequestId.current
    setLoading(true)
    setError('')
    try {
      if (view === 'finance') {
        setReport(null)
        const query = new URLSearchParams({ period, channel, from: dateRange.from, to: dateRange.to })
        const response = await apiFetch(`/api/owner/analytics?${query}`, token)
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || 'Could not load sales analytics.')
        if (requestId !== loadRequestId.current) return
        setReport(result)
      } else if (view === 'invoices') {
        setSelectedInvoice(null)
        const response = await apiFetch('/api/owner/invoices', token)
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || 'Could not load invoices.')
        if (requestId !== loadRequestId.current) return
        setInvoices(result)
      } else {
        const [discountsResponse, medicinesResponse] = await Promise.all([
          apiFetch('/api/owner/discounts', token),
          apiFetch('/api/owner/medicines', token),
        ])
        const [discountResult, medicinesResult] = await Promise.all([
          discountsResponse.json(), medicinesResponse.json(),
        ])
        if (!discountsResponse.ok) throw new Error(discountResult.error || 'Could not load discount campaigns.')
        if (!medicinesResponse.ok) throw new Error(medicinesResult.error || 'Could not load pharmacy medicines.')
        if (requestId !== loadRequestId.current) return
        setDiscounts(discountResult)
        setMedicines(medicinesResult)
      }
    } catch (requestError) {
      if (requestId === loadRequestId.current) {
        setError(requestError instanceof Error ? requestError.message : 'Could not load this pharmacy screen.')
      }
    } finally {
      if (requestId === loadRequestId.current) setLoading(false)
    }
  }, [apiFetch, channel, dateRange.from, dateRange.to, period, token, view])

  useEffect(() => {
    let cancelled = false
    const timer = window.setTimeout(() => {
      if (!cancelled) void loadFinance()
    }, 0)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      loadRequestId.current += 1
    }
  }, [loadFinance])

  const submitDiscount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!discountForm.appliesToAllMedicines && discountForm.medicineIds.length === 0) {
      setError('Choose at least one active medicine, or apply the campaign to all active medicines.')
      return
    }
    if (discountForm.startsAt && discountForm.startsAt > discountForm.expiresAt) {
      setError('The start date must be on or before the expiry date.')
      return
    }
    const startsAt = discountForm.startsAt ? campaignDateToIso(discountForm.startsAt) : null
    const expiresAt = campaignDateToIso(discountForm.expiresAt, true)
    if ((discountForm.startsAt && !startsAt) || !expiresAt) {
      setError('Enter valid campaign dates.')
      return
    }
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const response = await apiFetch(
        editingDiscountId ? `/api/owner/discounts/${editingDiscountId}` : '/api/owner/discounts',
        token,
        {
        method: editingDiscountId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: discountForm.code.trim().toUpperCase(),
          campaignName: discountForm.campaignName.trim(),
          description: discountForm.description.trim(),
          discountType: discountForm.discountType,
          discountValue: Number(discountForm.discountValue),
          minimumOrder: Number(discountForm.minimumOrder),
          startsAt,
          expiresAt,
          isActive: discountForm.isActive,
          medicineIds: discountForm.appliesToAllMedicines ? [] : discountForm.medicineIds,
        }),
        },
      )
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not save discount campaign.')
      setDiscountForm(emptyDiscountForm())
      setEditingDiscountId(null)
      setMessage(editingDiscountId ? `Campaign ${result.code} updated.` : `Campaign ${result.code} created.`)
      await loadFinance()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not save discount campaign.')
    } finally {
      setSaving(false)
    }
  }

  const editDiscount = (discount: OwnerDiscount) => {
    const selectedMedicineIds = discount.medicineIds.filter((id) =>
      medicines.some((medicine) => medicine.id === id && medicine.available),
    )
    setEditingDiscountId(discount.id)
    setDiscountForm({
      code: discount.code,
      campaignName: discount.campaignName ?? '',
      description: discount.description ?? '',
      discountType: discount.discountType,
      discountValue: String(discount.discountValue),
      minimumOrder: String(discount.minimumOrder),
      startsAt: campaignDateInput(discount.startsAt),
      expiresAt: campaignDateInput(discount.expiresAt),
      medicineIds: selectedMedicineIds,
      appliesToAllMedicines: discount.medicineIds.length === 0,
      isActive: discount.isActive,
    })
    setError('')
    setMessage('')
  }

  const cancelDiscountEdit = () => {
    setEditingDiscountId(null)
    setDiscountForm(emptyDiscountForm())
    setError('')
    setMessage('')
  }

  const toggleDiscount = async (discount: OwnerDiscount) => {
    setError('')
    setMessage('')
    try {
      const response = await apiFetch(`/api/owner/discounts/${discount.id}`, token, {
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
      const response = await apiFetch(`/api/owner/invoices/${invoiceId}`, token)
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not open invoice.')
      setSelectedInvoice(result)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not open invoice.')
    }
  }

  const currency = (amount: number | null) => amount === null || !Number.isFinite(amount)
    ? 'Not available'
    : formatOwnerCurrency(amount)
  const normalizedInvoiceSearch = invoiceSearch.trim().toLocaleLowerCase()
  const visibleInvoices = invoices.filter((invoice) => (
    (invoiceChannel === 'all' || invoice.channel === invoiceChannel) &&
    (!normalizedInvoiceSearch || [
      invoice.invoiceNumber,
      invoice.orderNumber,
      invoice.customerName || '',
    ].some((value) => value.toLocaleLowerCase().includes(normalizedInvoiceSearch)))
  ))
  const visibleInvoiceValue = visibleInvoices.reduce((sum, invoice) => sum + Math.round(invoice.total * 100), 0) / 100
  const visiblePaidValue = visibleInvoices
    .filter((invoice) => invoice.paymentStatus === 'paid')
    .reduce((sum, invoice) => sum + Math.round(invoice.total * 100), 0) / 100
  const visiblePendingValue = visibleInvoices
    .filter((invoice) => invoice.paymentStatus === 'pending')
    .reduce((sum, invoice) => sum + Math.round(invoice.total * 100), 0) / 100
  const trend = useMemo(() => {
    if (!report) return []
    const totalsByPeriod = new Map<string, number>()
    for (const row of report.series) {
      if (!row.periodStart) continue
      totalsByPeriod.set(
        row.periodStart,
        (totalsByPeriod.get(row.periodStart) ?? 0) + row.paidMerchandiseRevenue,
      )
    }
    const from = new Date(`${dateRange.from}T00:00:00`)
    const to = new Date(`${dateRange.to}T00:00:00`)
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return []
    if (period === 'week') from.setDate(from.getDate() - ((from.getDay() + 6) % 7))
    const values: Array<{ key: string; label: string; amount: number }> = []
    for (const cursor = new Date(from); cursor <= to; cursor.setDate(cursor.getDate() + (period === 'week' ? 7 : 1))) {
      const key = financeDateKey(cursor)
      values.push({
        key,
        label: period === 'week'
          ? cursor.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
          : cursor.toLocaleDateString('en-IN', { weekday: 'short' }),
        amount: totalsByPeriod.get(key) ?? 0,
      })
    }
    return values
  }, [dateRange.from, dateRange.to, period, report])
  const trendMaximum = Math.max(0, ...trend.map((item) => item.amount))
  const activeMedicines = medicines.filter((medicine) => medicine.available)
  const medicineById = new Map<number, InventoryRecord>(
    medicines.map((medicine): [number, InventoryRecord] => [medicine.id, medicine]),
  )
  const discountStatus = (discount: OwnerDiscount) => {
    if (!discount.isActive) return 'Inactive'
    const startsAt = campaignDateInput(discount.startsAt)
    const expiresAt = campaignDateInput(discount.expiresAt)
    if (startsAt && startsAt > dateRange.to) return 'Scheduled'
    if (expiresAt && expiresAt < dateRange.to) return 'Expired'
    return 'Active'
  }

  return (
    <section className={`finance-workspace o18-workspace o18-view-${view}`}>
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      {message && <p className="owner-form-success" role="status">{message}</p>}

      {view === 'finance' && (
        <section className="o18-finance-screen">
          <header className="o18-screen-heading">
            <div><span className="o18-eyebrow">PHARMACY WORKSPACE</span><h3>Finance &amp; sales</h3>
              <p>Recorded sales and estimated gross profit for your pharmacy.</p></div>
            <button type="button" className="o18-refresh" onClick={() => void loadFinance()} disabled={loading}>Refresh</button>
          </header>
          <div className="o18-range-tabs" role="group" aria-label="Sales date range">
            {([
              ['week', 'This week'],
              ['today', 'Today'],
              ['month', 'This month'],
            ] as const).map(([value, label]) => (
              <button key={value} type="button" aria-pressed={range === value} onClick={() => setRange(value)}>{label}</button>
            ))}
          </div>
          <div className="o18-channel-tabs" role="group" aria-label="Sales channel">
            {([
              ['all', 'All channels'],
              ['ONLINE', 'Online'],
              ['POS', 'POS'],
            ] as const).map(([value, label]) => (
              <button key={value} type="button" aria-pressed={channel === value} onClick={() => setChannel(value)}>{label}</button>
            ))}
          </div>
          {loading && !report ? <p className="o18-loading" role="status">Loading sales report…</p> : report && (
            <>
              <p className="o18-period-label">{safeFinanceDate(dateRange.from)} – {safeFinanceDate(dateRange.to)} · {report.pharmacy.name}</p>
              <p className="o18-definition">{report.financialDefinition}</p>
              <div className="o18-summary-grid">
                <article><span>Paid sales</span><strong>{currency(report.totals.paidMerchandiseRevenue)}</strong><small>Net of discounts; excludes tax and delivery</small></article>
                <article><span>Estimated profit</span><strong>{currency(report.totals.grossProfit)}</strong>
                  <small>{report.totals.grossProfit === null
                    ? report.totals.paidOrderCount === 0 ? 'No paid sales in this period' : 'Cost data incomplete'
                    : 'Gross profit, not net profit'}</small></article>
                <article><span>Transactions</span><strong>{report.totals.orderCount.toLocaleString('en-IN')}</strong><small>Online + POS; all payment states</small></article>
                <article><span>Recorded discounts</span><strong>{currency(report.totals.paidDiscounts)}</strong><small>Discounts on paid sales</small></article>
              </div>
              <section className="o18-trend-panel" aria-label="Sales trend">
                <div className="o18-trend-heading"><strong>Sales trend</strong><span>{range === 'today' ? 'Today' : range === 'week' ? 'This week' : 'This month'}</span></div>
                {trend.length ? (
                  <div className="o18-chart" role="img" aria-label={`Paid sales trend from ${safeFinanceDate(dateRange.from)} to ${safeFinanceDate(dateRange.to)}`}>
                    {trend.map((item) => (
                      <div className="o18-chart-column" key={item.key} title={`${safeFinanceDate(item.key)} · ${currency(item.amount)}`}>
                        <div className="o18-bar-track"><span className={trendMaximum > 0 && item.amount === trendMaximum ? 'highlight' : ''} style={{ height: `${trendMaximum > 0 ? Math.max(3, item.amount / trendMaximum * 100) : 3}%` }} /></div>
                        <small>{item.label}</small>
                      </div>
                    ))}
                  </div>
                ) : <p className="o18-empty">No sales data is available for this period.</p>}
                <div className="o18-chart-legend"><span />Paid merchandise sales</div>
              </section>
              <p className="o18-payment-state">Pending {currency(report.totals.pendingAmount)} · Failed {currency(report.totals.failedAmount)} · Refunded {currency(report.totals.refundedAmount)}</p>
              <p className="o18-profit-note">Profit estimates are withheld if any paid item is missing a known allocated batch cost. Estimates exclude operating costs and are not net profit.</p>
              {!report.series.length && <p className="o18-empty">No recorded orders match these dates and channel.</p>}
            </>
          )}
          {loading && report && <p className="o18-updating" role="status">Updating report…</p>}
          <button type="button" className="o18-invoices-button" onClick={() => navigate('/dashboard/invoices')}>View invoices</button>
        </section>
      )}

      {view === 'invoices' && (
        <section className="finance-panel o28-invoices-screen">
          <div className="purchase-form-title">
            <div><h3>Pharmacy invoices</h3><p>Invoices are snapshots of recorded sales, payment state, tax, and discounts.</p></div>
            <button type="button" className="quiet-action" onClick={() => navigate('/dashboard/finance')}>Back to finance</button>
          </div>
          <div className="o28-channel-tabs" role="group" aria-label="Filter invoices by channel">
            {([
              ['all', 'All'],
              ['ONLINE', 'Online'],
              ['POS', 'POS'],
            ] as const).map(([value, label]) => (
              <button key={value} type="button" aria-pressed={invoiceChannel === value} onClick={() => setInvoiceChannel(value)}>{label}</button>
            ))}
          </div>
          <label className="o28-invoice-search">
            <span>Search invoice or order ID</span>
            <input type="search" value={invoiceSearch} onChange={(event) => setInvoiceSearch(event.target.value)} placeholder="Invoice, order, or customer" />
          </label>
          {!loading && (
            <div className="o28-invoice-summary" aria-live="polite">
              <article><span>Invoices shown</span><strong>{visibleInvoices.length.toLocaleString('en-IN')}</strong></article>
              <article><span>Shown invoice value</span><strong>{currency(visibleInvoiceValue)}</strong></article>
              <article><span>Shown as paid</span><strong>{currency(visiblePaidValue)}</strong></article>
              <article><span>Shown as pending</span><strong>{currency(visiblePendingValue)}</strong></article>
            </div>
          )}
          <p className="o28-payment-note">Totals apply to matching invoices shown here. Payment statuses reflect pharmacy records, not external gateway reconciliation.</p>
          {loading ? <p role="status">Loading invoices…</p> : visibleInvoices.length ? (
            <div className="finance-invoice-list">{visibleInvoices.map((invoice) => (
              <article key={invoice.id}>
                <div><strong>{invoice.invoiceNumber}</strong><span>{invoice.orderNumber} · {invoice.channel} · {invoice.paymentStatus}</span>
                  <small>{invoice.customerName || 'Walk-in customer'} · {safeFinanceTimestamp(invoice.issuedAt)}</small></div>
                <strong>{currency(invoice.total)}</strong>
                <button type="button" className="quiet-action" onClick={() => void showInvoice(invoice.id)}>View / print</button>
              </article>
            ))}</div>
          ) : invoices.length ? <p>No invoices match this filter.</p> : <p>No invoices have been issued.</p>}
          {selectedInvoice && (
            <section className="finance-panel finance-invoice-print">
              <div className="purchase-form-title no-print">
                <div><h3>Invoice {selectedInvoice.invoiceNumber}</h3><p>Order {selectedInvoice.orderNumber} · {selectedInvoice.paymentStatus}</p></div>
                <div><button type="button" className="quiet-action" onClick={() => navigate(`/dashboard/orders/${selectedInvoice.orderId}`)}>View order details</button>
                  <button type="button" className="primary-cta dark" onClick={() => window.print()}>Print / Save PDF</button>
                  <button type="button" className="quiet-action" onClick={() => setSelectedInvoice(null)}>Close</button></div>
              </div>
              <div className="finance-invoice-heading">
                <div><h2>{selectedInvoice.pharmacy.legalName || selectedInvoice.pharmacy.name || 'Pharmacy'}</h2>
                  <p>{[selectedInvoice.pharmacy.address, selectedInvoice.pharmacy.city, selectedInvoice.pharmacy.state, selectedInvoice.pharmacy.postalCode].filter(Boolean).join(', ')}</p>
                  <p>{selectedInvoice.pharmacy.phone}{selectedInvoice.pharmacy.gstin ? ` · GSTIN ${selectedInvoice.pharmacy.gstin}` : ''}</p></div>
                <div><strong>{selectedInvoice.invoiceNumber}</strong><p>{safeFinanceTimestamp(selectedInvoice.issuedAt)}</p></div>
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
      )}

      {view === 'discounts' && (
        <section className="o19-discounts-screen">
          <header className="o19-screen-heading">
            <div><span className="o18-eyebrow">PHARMACY WORKSPACE</span><h3>Discount campaigns</h3>
              <p>Manage this pharmacy’s offers. Checkout rechecks code, dates, products, and price.</p></div>
            <button type="button" className="quiet-action" onClick={() => navigate('/dashboard/finance')}>View finance</button>
          </header>
          {loading ? <p role="status">Loading campaigns and active products…</p> : (
            <>
              <section className="o19-campaign-list" aria-label="Existing campaigns">
                {discounts.map((discount) => {
                  const status = discountStatus(discount)
                  const productNames = discount.medicineIds.map((id) => medicineById.get(id)?.name).filter(Boolean)
                  return (
                    <article className="o19-campaign-card" key={discount.id}>
                      <div className="o19-campaign-heading">
                        <div><h4>{discount.campaignName || discount.code}</h4><p>{discount.code} · Pharmacy-specific offer</p></div>
                        <span className={`o19-status-pill ${status.toLowerCase()}`}>{status}</span>
                      </div>
                      <dl>
                        <div><dt>Discount</dt><dd>{discount.discountType === 'percentage' ? `${discount.discountValue}%` : currency(discount.discountValue)}</dd></div>
                        <div><dt>Applies to</dt><dd>{productNames.length ? productNames.join(', ') : 'All active medicines'}</dd></div>
                        <div><dt>Minimum order</dt><dd>{currency(discount.minimumOrder)}</dd></div>
                        <div><dt>Ends</dt><dd>{safeFinanceDate(discount.expiresAt)}</dd></div>
                      </dl>
                      {discount.description && <p className="o19-campaign-description">{discount.description}</p>}
                      <div className="o19-campaign-actions">
                        <button type="button" className="quiet-action" onClick={() => editDiscount(discount)}>Edit campaign</button>
                        <button type="button" className="quiet-action" onClick={() => void toggleDiscount(discount)}>
                          {discount.isActive ? 'Pause campaign' : 'Activate campaign'}
                        </button>
                      </div>
                    </article>
                  )
                })}
                {!discounts.length && <p className="o19-empty">No campaigns yet. Create an offer below.</p>}
              </section>
              <section className="o19-form-panel">
                <h4>{editingDiscountId ? 'Edit campaign' : 'Create campaign'}</h4>
                <form className="o19-campaign-form" onSubmit={(event) => void submitDiscount(event)}>
                  <label>Campaign name<input required minLength={2} maxLength={120} placeholder="Offer name" value={discountForm.campaignName} onChange={(event) => setDiscountForm({ ...discountForm, campaignName: event.target.value })} /></label>
                  <label>Checkout code<input required minLength={3} maxLength={32} pattern="[A-Za-z0-9][A-Za-z0-9_-]{2,31}" autoCapitalize="characters" placeholder="e.g. WELLNESS10" value={discountForm.code} onChange={(event) => setDiscountForm({ ...discountForm, code: event.target.value.toUpperCase() })} /></label>
                  <label>Discount type<select value={discountForm.discountType} onChange={(event) => setDiscountForm({ ...discountForm, discountType: event.target.value as typeof discountForm.discountType })}><option value="percentage">Percentage</option><option value="fixed">Fixed amount (₹)</option></select></label>
                  <label>Discount value{discountForm.discountType === 'percentage' ? ' (%)' : ' (₹)'}<input required type="number" min="0.01" max={discountForm.discountType === 'percentage' ? 100 : undefined} step="0.01" value={discountForm.discountValue} onChange={(event) => setDiscountForm({ ...discountForm, discountValue: event.target.value })} /></label>
                  <label>Minimum cart (₹)<input type="number" min="0" step="0.01" value={discountForm.minimumOrder} onChange={(event) => setDiscountForm({ ...discountForm, minimumOrder: event.target.value })} /></label>
                  <label>Start date<input type="date" value={discountForm.startsAt} max={discountForm.expiresAt || undefined} onChange={(event) => setDiscountForm({ ...discountForm, startsAt: event.target.value })} /></label>
                  <label>End date<input required type="date" min={discountForm.startsAt || undefined} value={discountForm.expiresAt} onChange={(event) => setDiscountForm({ ...discountForm, expiresAt: event.target.value })} /></label>
                  <label className="o19-all-products"><input type="checkbox" checked={discountForm.appliesToAllMedicines} onChange={(event) => setDiscountForm({
                    ...discountForm,
                    appliesToAllMedicines: event.target.checked,
                    medicineIds: event.target.checked ? [] : discountForm.medicineIds,
                  })} /> Apply to all active medicines</label>
                  {!discountForm.appliesToAllMedicines && (
                    <fieldset className="o19-product-picker">
                      <legend>Applicable products</legend>
                      {activeMedicines.length ? activeMedicines.map((medicine) => (
                        <label key={medicine.id}>
                          <input type="checkbox" checked={discountForm.medicineIds.includes(medicine.id)} onChange={(event) => setDiscountForm({
                            ...discountForm,
                            medicineIds: event.target.checked
                              ? [...new Set([...discountForm.medicineIds, medicine.id])]
                              : discountForm.medicineIds.filter((id) => id !== medicine.id),
                          })} />
                          <span>{medicine.name}<small>{medicine.category} · {medicine.sku || 'No SKU'}</small></span>
                        </label>
                      )) : <p>No active medicines are available for this pharmacy.</p>}
                    </fieldset>
                  )}
                  <label className="o19-description">Description<textarea maxLength={500} value={discountForm.description} onChange={(event) => setDiscountForm({ ...discountForm, description: event.target.value })} /></label>
                  <div className="o19-form-actions">
                    <button className="primary-cta dark" type="submit" disabled={saving || loading || (!discountForm.appliesToAllMedicines && !activeMedicines.length)}>
                      {saving ? 'Saving…' : editingDiscountId ? 'Save campaign' : 'Create campaign'}
                    </button>
                    {editingDiscountId && <button type="button" className="quiet-action" onClick={cancelDiscountEdit}>Cancel edit</button>}
                  </div>
                </form>
              </section>
            </>
          )}
        </section>
      )}
    </section>
  )
}

function PharmacySuppliersScreen({ token }: { token: string }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const previewMode = searchParams.get('preview') === 'demo'
  const previewState = searchParams.get('state') || 'populated'
  const view = searchParams.get('view') || 'list'
  const selectedSupplierId = Number(searchParams.get('supplierId'))
  const [realSuppliers, setRealSuppliers] = useState<SupplierRecord[]>([])
  const [previewSuppliers, setPreviewSuppliers] = useState<SupplierRecord[]>(() => DEMO_SUPPLIERS.map((supplier) => ({ ...supplier })))
  const suppliers = previewMode ? previewSuppliers : realSuppliers
  const [editingId, setEditingId] = useState<number | null>(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')
  const [form, setForm] = useState({
    name: '', contactName: '', phone: '', email: '', address: '', gstin: '', isActive: true,
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const setScreen = (nextView: 'list' | 'detail' | 'form', supplierId?: number) => {
    const next = new URLSearchParams(searchParams)
    if (nextView === 'list') next.delete('view')
    else next.set('view', nextView)
    if (supplierId) next.set('supplierId', String(supplierId))
    else next.delete('supplierId')
    setSearchParams(next)
  }

  const setPreviewState = (nextState: string) => {
    const next = new URLSearchParams(searchParams)
    next.set('preview', 'demo')
    next.set('state', nextState)
    setSearchParams(next)
  }

  const loadSuppliers = useCallback(async () => {
    try {
      const response = await ownerApiFetch('/api/owner/suppliers', token)
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not load suppliers.')
      setRealSuppliers(result)
      setError('')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load suppliers.')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    if (!previewMode) void loadSuppliers()
  }, [loadSuppliers, previewMode])

  const reset = () => {
    setEditingId(null)
    setForm({ name: '', contactName: '', phone: '', email: '', address: '', gstin: '', isActive: true })
    setError('')
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!form.phone.trim() && !form.email.trim()) {
      setError('Enter at least one contact method: phone or email.')
      return
    }
    setSaving(true)
    setError('')
    setMessage('')
    try {
      if (previewMode) {
        if (editingId) {
          setPreviewSuppliers((current) => current.map((supplier) => supplier.id === editingId
            ? { ...supplier, ...form }
            : supplier))
        } else {
          const nextId = Math.max(9200, ...previewSuppliers.map((supplier) => supplier.id)) + 1
          setPreviewSuppliers((current) => [...current, { ...form, id: nextId }])
        }
        setMessage(editingId ? 'Supplier updated in this temporary preview.' : 'Supplier added to this temporary preview.')
        reset()
        setScreen('list')
        return
      }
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
      setScreen('list')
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
    setScreen('form', supplier.id)
  }

  const visibleSuppliers = suppliers.filter((supplier) => {
    const query = search.trim().toLowerCase()
    const matchesQuery = !query || [
      supplier.name, supplier.contactName, supplier.phone, supplier.email, supplier.address,
    ].some((value) => value?.toLowerCase().includes(query))
    const matchesStatus = statusFilter === 'all'
      || (statusFilter === 'active' ? supplier.isActive : !supplier.isActive)
    return matchesQuery && matchesStatus
  })
  const selectedSupplier = suppliers.find((supplier) => supplier.id === selectedSupplierId)
  const supplierOrders = DEMO_SUPPLIER_PURCHASE_ORDERS.filter((order) => order.supplierId === selectedSupplierId)
  const currency = formatOwnerCurrency
  const isPreviewLoading = previewMode && previewState === 'loading'
  const isPreviewError = previewMode && previewState === 'error'
  const isPreviewEmpty = previewMode && previewState === 'empty'

  const openNewSupplierForm = () => {
    reset()
    setMessage('')
    setScreen('form')
  }

  const openPurchases = (purchaseView: 'orders' | 'receipts', supplierId?: number) => {
    if (!previewMode) {
      navigate('/dashboard/purchases')
      return
    }
    const query = new URLSearchParams({ preview: 'demo', state: previewState, view: purchaseView })
    if (supplierId) query.set('supplierId', String(supplierId))
    navigate(`/dashboard/purchases?${query.toString()}`)
  }

  return (
    <section className="o14-workspace">
      {previewMode && (
        <div className="o14-preview-toolbar">
          <div><strong>Isolated UI preview</strong><span>Temporary sample data only. No supplier or receipt changes are sent to the server.</span></div>
          <label>Preview state
            <select aria-label="Preview state" value={previewState} onChange={(event) => setPreviewState(event.target.value)}>
              <option value="populated">Populated</option><option value="empty">Empty</option>
              <option value="loading">Loading</option><option value="error">Error</option>
            </select>
          </label>
        </div>
      )}
      <header className="o14-page-heading">
        <button type="button" className="o14-back-button" onClick={() => view === 'list' ? navigate('/dashboard') : setScreen('list')}>
          <ArrowLeft className="icon" /> Back
        </button>
        <div><span className="o14-eyebrow">PHARMACY OPERATIONS</span>
          <h2>{view === 'form' ? (editingId ? 'Edit supplier' : 'Supplier form') : view === 'detail' ? 'Supplier details' : 'Suppliers'}</h2>
          <p>{view === 'form' ? 'Keep supplier contacts accurate for purchasing.' : 'Manage trusted medicine and healthcare suppliers.'}</p>
        </div>
        {view === 'list' && <button type="button" className="primary-cta dark o14-add-button" onClick={openNewSupplierForm}><Plus className="icon" /> Add supplier</button>}
      </header>
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      {message && <p className="verification-success" role="status">{message}</p>}

      {view === 'form' ? (
        <form className="o14-form-card" onSubmit={(event) => void submit(event)}>
          <h3>{editingId ? 'Supplier contact' : 'New supplier contact'}</h3>
          <div className="purchase-form-grid">
            <label>Supplier / company name<input required maxLength={160} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
            <label>Contact person<input maxLength={120} value={form.contactName} onChange={(event) => setForm({ ...form, contactName: event.target.value })} /></label>
            <label>Phone<input type="tel" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></label>
            <label>Email<input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>
            <label>GSTIN<input maxLength={15} value={form.gstin} onChange={(event) => setForm({ ...form, gstin: event.target.value.toUpperCase() })} /></label>
            <label className="purchase-form-wide">Address<textarea maxLength={500} value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} /></label>
            {editingId !== null && <label className="purchase-active-toggle"><input type="checkbox" checked={form.isActive} onChange={(event) => setForm({ ...form, isActive: event.target.checked })} /> Active for new purchase orders</label>}
          </div>
          <div className="purchase-form-actions">
            <button className="quiet-action" type="button" onClick={() => { reset(); setScreen(editingId ? 'detail' : 'list', editingId || undefined) }}>Cancel</button>
            <button className="primary-cta dark" type="submit" disabled={saving}>{saving ? 'Saving…' : editingId ? 'Save supplier' : 'Add supplier'}</button>
          </div>
          <small>At least one contact method (phone or email) is required.</small>
        </form>
      ) : view === 'detail' ? (
        selectedSupplier ? (
          <section className="o14-detail-card">
            <div className="o14-detail-heading">
              <span className="o14-supplier-mark"><Store aria-hidden="true" /></span>
              <div><span className={`o14-status-pill ${selectedSupplier.isActive ? 'active' : 'inactive'}`}>{selectedSupplier.isActive ? 'Active' : 'Inactive'}</span>
                <h3>{selectedSupplier.name}</h3><p>{selectedSupplier.contactName || 'Supplier contact'}</p></div>
              <button type="button" className="quiet-action" onClick={() => edit(selectedSupplier)}><Pencil className="icon" /> Edit</button>
            </div>
            <div className="o14-contact-grid">
              {selectedSupplier.phone && <a href={`tel:${selectedSupplier.phone}`}><Phone aria-hidden="true" /><span><small>Phone</small>{selectedSupplier.phone}</span></a>}
              {selectedSupplier.email && <a href={`mailto:${selectedSupplier.email}`}><Mail aria-hidden="true" /><span><small>Email</small>{selectedSupplier.email}</span></a>}
              {selectedSupplier.address && <div><MapPin aria-hidden="true" /><span><small>Address</small>{selectedSupplier.address}</span></div>}
              {selectedSupplier.gstin && <div><Store aria-hidden="true" /><span><small>GSTIN</small>{selectedSupplier.gstin}</span></div>}
            </div>
            {previewMode && (
              <>
                <div className="o14-section-heading"><h3>Purchase history</h3><button type="button" className="text-action" onClick={() => openPurchases('orders', selectedSupplier.id)}>View all orders <ChevronRight className="icon" /></button></div>
                {supplierOrders.length ? supplierOrders.map((order) => (
                  <article className="o14-history-row" key={order.id}>
                    <div><strong>{order.orderNumber}</strong><span>{order.lines.length} items · {new Date(`${order.createdAt}T00:00:00`).toLocaleDateString()}</span></div>
                    <span className={`o14-status-pill ${order.status === 'received' ? 'active' : 'pending'}`}>{order.status.replace('_', ' ')}</span>
                  </article>
                )) : <p className="o14-muted">No purchase orders for this supplier in the preview.</p>}
                <div className="o14-section-heading"><h3>Recent receipts</h3><button type="button" className="text-action" onClick={() => openPurchases('receipts', selectedSupplier.id)}>View receipts <ChevronRight className="icon" /></button></div>
                {supplierOrders.flatMap((order) => order.receipts).length ? supplierOrders.flatMap((order) => order.receipts).map((receipt) => (
                  <article className="o14-history-row" key={receipt.id}>
                    <div><strong>{receipt.receiptNumber}</strong><span>{receipt.supplierInvoiceNumber} · {receipt.itemCount} items · {new Date(`${receipt.receivedAt}T00:00:00`).toLocaleDateString()}</span></div>
                    <strong>{currency(receipt.total)}</strong>
                  </article>
                )) : <p className="o14-muted">No receipts recorded in this preview.</p>}
              </>
            )}
            <div className="o14-detail-actions">
              <button type="button" className="primary-cta dark" onClick={() => openPurchases('orders', selectedSupplier.id)}><ClipboardList className="icon" /> Purchase orders</button>
              <button type="button" className="quiet-action" onClick={() => openPurchases('receipts', selectedSupplier.id)}><Package className="icon" /> Purchase receipts</button>
            </div>
          </section>
        ) : <p className="owner-form-error" role="alert">This supplier could not be found. Return to the directory and select another supplier.</p>
      ) : (
        <>
          <section className="o14-search-panel" aria-label="Search and filter suppliers">
            <label className="o14-search-box"><Search aria-hidden="true" /><input aria-label="Search suppliers" placeholder="Search supplier, contact, phone..." value={search} onChange={(event) => setSearch(event.target.value)} /></label>
            <label className="o14-filter-box"><SlidersHorizontal aria-hidden="true" /><span className="sr-only">Filter suppliers</span>
              <select aria-label="Filter suppliers" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}>
                <option value="all">All suppliers</option><option value="active">Active</option><option value="inactive">Inactive</option>
              </select>
            </label>
          </section>

          <section className="o14-list-panel">
            <div className="o14-section-heading"><div><span className="o14-eyebrow">YOUR NETWORK</span><h3>Supplier directory</h3></div><span className="o14-count">{isPreviewEmpty ? 0 : visibleSuppliers.length}</span></div>
            {isPreviewLoading || (!previewMode && loading) ? (
              <p className="o14-state-message" aria-live="polite">Loading suppliers…</p>
            ) : isPreviewError ? (
              <div className="o14-state-message" role="alert"><strong>Supplier preview unavailable</strong><p>This is a sample preview error; no supplier API request was made.</p><button className="quiet-action" type="button" onClick={() => setPreviewState('populated')}>Reload preview</button></div>
            ) : isPreviewEmpty || (!visibleSuppliers.length && !error) ? (
              <div className="o14-empty-state"><Store aria-hidden="true" /><strong>{search || statusFilter !== 'all' ? 'No matching suppliers' : 'No suppliers yet'}</strong>
                <p>{search || statusFilter !== 'all' ? 'Try another search or status filter.' : 'Add your first supplier contact to get started.'}</p>
                {!search && statusFilter === 'all' && <button type="button" className="primary-cta dark" onClick={openNewSupplierForm}><Plus className="icon" /> Add supplier</button>}
              </div>
            ) : error ? (
              <p className="o14-state-message" role="alert">Could not load suppliers. {error}</p>
            ) : (
              <div className="o14-supplier-list">
                {visibleSuppliers.map((supplier) => {
                  const supplierOrders = DEMO_SUPPLIER_PURCHASE_ORDERS.filter((order) => order.supplierId === supplier.id)
                  const receiptCount = supplierOrders.reduce((count, order) => count + order.receipts.length, 0)
                  return (
                    <article className="o14-supplier-card" key={supplier.id}>
                      <button type="button" className="o14-supplier-open" onClick={() => setScreen('detail', supplier.id)} aria-label={`Open ${supplier.name} details`}>
                        <span className="o14-supplier-mark"><Store aria-hidden="true" /></span>
                        <span className="o14-supplier-copy"><span className="o14-supplier-title">{supplier.name}<span className={`o14-status-pill ${supplier.isActive ? 'active' : 'inactive'}`}>{supplier.isActive ? 'Active' : 'Inactive'}</span></span>
                          <span className="o14-supplier-contact">{supplier.contactName || 'Supplier contact'} · {supplier.phone || supplier.email || 'No contact details'}</span>
                          {supplier.email && supplier.phone && <span className="o14-supplier-contact">{supplier.email}</span>}
                          {previewMode && <span className="o14-supplier-meta">{supplierOrders.length} purchase orders · {receiptCount} receipts</span>}
                        </span>
                        <ChevronRight className="o14-chevron" aria-hidden="true" />
                      </button>
                      <button type="button" className="o14-edit-action" onClick={() => edit(supplier)} aria-label={`Edit ${supplier.name}`}><Pencil aria-hidden="true" /></button>
                    </article>
                  )
                })}
              </div>
            )}
          </section>

          <section className="o14-purchasing-panel">
            <div className="o14-section-heading"><div><span className="o14-eyebrow">STOCK MANAGEMENT</span><h3>Purchasing</h3></div></div>
            <div className="o14-purchase-links">
              <button type="button" className="o14-purchase-link" onClick={() => openPurchases('orders')}>
                <span className="o14-link-icon"><ClipboardList aria-hidden="true" /></span><span><strong>Purchase orders</strong><small>Review orders and supplier status</small></span><ChevronRight aria-hidden="true" />
              </button>
              <button type="button" className="o14-purchase-link" onClick={() => openPurchases('receipts')}>
                <span className="o14-link-icon orange"><Package aria-hidden="true" /></span><span><strong>Purchase receipts</strong><small>Recent deliveries and stock receipts</small></span><ChevronRight aria-hidden="true" />
              </button>
            </div>
          </section>
          <aside className="o14-privacy-note"><LockKeyhole aria-hidden="true" /><p><strong>Your supplier data stays private.</strong><span>Supplier contacts and purchase records are scoped to your pharmacy.</span></p></aside>
        </>
      )}
    </section>
  )
}

function DemoPurchasingPreview() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [orders, setOrders] = useState(DEMO_SUPPLIER_PURCHASE_ORDERS.map((order) => ({ ...order, lines: order.lines.map((line) => ({ ...line })), receipts: [...order.receipts] })))
  const [receiptQuantity, setReceiptQuantity] = useState('1')
  const [invoiceNumber, setInvoiceNumber] = useState('')
  const [message, setMessage] = useState('')
  const view = searchParams.get('view') || 'orders'
  const previewState = searchParams.get('state') || 'populated'
  const selectedSupplierId = Number(searchParams.get('supplierId'))
  const selectedOrderId = Number(searchParams.get('orderId'))
  const selectedOrder = orders.find((order) => order.id === selectedOrderId)
  const eligibleOrder = selectedOrder && ['ordered', 'partially_received'].includes(selectedOrder.status)
  const setView = (nextView: string, orderId?: number) => {
    const next = new URLSearchParams(searchParams)
    next.set('preview', 'demo')
    next.set('view', nextView)
    if (orderId) next.set('orderId', String(orderId))
    else next.delete('orderId')
    setMessage('')
    setSearchParams(next)
  }
  const setState = (nextState: string) => {
    const next = new URLSearchParams(searchParams)
    next.set('preview', 'demo')
    next.set('state', nextState)
    setSearchParams(next)
  }
  const returnToSuppliers = () => navigate('/dashboard/suppliers?preview=demo&state=populated')
  const filteredOrders = orders.filter((order) => !selectedSupplierId || order.supplierId === selectedSupplierId)
  const receiptRows = filteredOrders.flatMap((order) => order.receipts.map((receipt) => ({ ...receipt, orderNumber: order.orderNumber })))
  const remainingQuantity = selectedOrder?.lines.reduce((sum, line) => sum + line.orderedQuantity - line.receivedQuantity, 0) || 0
  const currency = formatOwnerCurrency

  const recordPreviewReceipt = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedOrder || !eligibleOrder) return
    const quantity = Number(receiptQuantity)
    if (!Number.isInteger(quantity) || quantity <= 0 || quantity > remainingQuantity) {
      setMessage(`Enter a whole quantity from 1 to ${remainingQuantity}.`)
      return
    }
    if (!invoiceNumber.trim()) {
      setMessage('Enter the supplier invoice number.')
      return
    }
    const newReceiptId = Math.max(9500, ...orders.flatMap((order) => order.receipts.map((receipt) => receipt.id))) + 1
    setOrders((current) => current.map((order) => {
      if (order.id !== selectedOrder.id) return order
      let outstanding = quantity
      const lines = order.lines.map((line) => {
        const remaining = line.orderedQuantity - line.receivedQuantity
        const receivedNow = Math.min(remaining, outstanding)
        outstanding -= receivedNow
        return { ...line, receivedQuantity: line.receivedQuantity + receivedNow }
      })
      const stillOutstanding = lines.some((line) => line.receivedQuantity < line.orderedQuantity)
      const receipt: DemoSupplierReceipt = {
        id: newReceiptId,
        receiptNumber: `GRN-DEMO-${newReceiptId - 9300}`,
        supplierInvoiceNumber: invoiceNumber.trim(),
        receivedAt: new Date().toISOString().slice(0, 10),
        itemCount: 1,
        total: quantity * 60,
      }
      return { ...order, lines, status: stillOutstanding ? 'partially_received' as const : 'received' as const, receipts: [receipt, ...order.receipts] }
    }))
    setView('orders')
    setMessage('Receipt simulated in this browser preview only. Nothing was saved to the database.')
  }

  return (
    <section className="o14-workspace o14-purchase-preview">
      <div className="o14-preview-toolbar">
        <div><strong>Isolated UI preview</strong><span>Sample purchase data stays in browser memory. No purchase API or database writes.</span></div>
        <label>Preview state<select aria-label="Preview state" value={previewState} onChange={(event) => setState(event.target.value)}>
          <option value="populated">Populated</option><option value="empty">Empty</option>
          <option value="loading">Loading</option><option value="error">Error</option>
        </select></label>
      </div>
      <header className="o14-page-heading">
        <button type="button" className="o14-back-button" onClick={view === 'receipt' ? () => setView('orders') : returnToSuppliers}><ArrowLeft className="icon" /> Back</button>
        <div><span className="o14-eyebrow">STOCK MANAGEMENT</span>
          <h2>{view === 'receipt' ? 'Record purchase receipt' : view === 'receipts' ? 'Purchase receipts' : 'Purchase orders'}</h2>
          <p>{view === 'receipt' ? 'O16 · Review and simulate an incoming delivery.' : view === 'receipts' ? 'O16 · Recent supplier deliveries and receipts.' : 'O15 · Track orders placed with your suppliers.'}</p>
        </div>
      </header>
      {message && <p className={message.startsWith('Enter') ? 'owner-form-error' : 'verification-success'} role={message.startsWith('Enter') ? 'alert' : 'status'}>{message}</p>}
      {view !== 'receipt' && <nav className="o14-purchase-tabs" aria-label="Purchasing screens">
        <button type="button" className={view === 'orders' ? 'selected' : ''} onClick={() => setView('orders')}>Purchase orders</button>
        <button type="button" className={view === 'receipts' ? 'selected' : ''} onClick={() => setView('receipts')}>Receipts</button>
      </nav>}

      {previewState === 'loading' ? (
        <p className="o14-state-message" aria-live="polite">Loading preview records…</p>
      ) : previewState === 'error' ? (
        <div className="o14-state-message" role="alert"><strong>Preview records unavailable</strong><p>Sample error state. No API request was made.</p><button type="button" className="quiet-action" onClick={() => setState('populated')}>Reload preview</button></div>
      ) : previewState === 'empty' ? (
        <div className="o14-empty-state"><Package aria-hidden="true" /><strong>No preview records</strong><p>Choose Populated in the preview state selector to restore the sample orders and receipts.</p></div>
      ) : view === 'receipt' ? (
        selectedOrder && eligibleOrder ? (
          <form className="o14-form-card o14-receipt-form" onSubmit={recordPreviewReceipt}>
            <div className="o14-section-heading"><div><span className="o14-eyebrow">{selectedOrder.orderNumber}</span><h3>{DEMO_SUPPLIERS.find((supplier) => supplier.id === selectedOrder.supplierId)?.name}</h3></div>
              <span className="o14-status-pill pending">{selectedOrder.status.replace('_', ' ')}</span></div>
            <div className="o14-preview-line-list">{selectedOrder.lines.map((line) => <div key={line.medicineName}><span>{line.medicineName}</span><strong>{line.receivedQuantity} / {line.orderedQuantity} received</strong></div>)}</div>
            <div className="purchase-form-grid">
              <label>Supplier invoice number<input required value={invoiceNumber} onChange={(event) => setInvoiceNumber(event.target.value)} placeholder="e.g. INV-DEMO-204" /></label>
              <label>Units received (up to {remainingQuantity})<input required type="number" min="1" max={remainingQuantity} step="1" value={receiptQuantity} onChange={(event) => setReceiptQuantity(event.target.value)} /></label>
            </div>
            <p className="o14-preview-disclaimer">Preview simulation only. It will update this screen's temporary sample data, not inventory or database records.</p>
            <div className="purchase-form-actions"><button type="button" className="quiet-action" onClick={() => setView('orders')}>Cancel</button><button type="submit" className="primary-cta dark"><PackageCheck className="icon" /> Simulate receipt</button></div>
          </form>
        ) : <div className="o14-empty-state"><Package aria-hidden="true" /><strong>Receipt not available</strong><p>This order is not eligible for receiving or could not be found.</p><button type="button" className="quiet-action" onClick={() => setView('orders')}>Back to purchase orders</button></div>
      ) : view === 'receipts' ? (
        <section className="o14-list-panel">
          <div className="o14-section-heading"><div><span className="o14-eyebrow">LATEST DELIVERIES</span><h3>Recent receipts</h3></div><span className="o14-count">{receiptRows.length}</span></div>
          {receiptRows.length ? receiptRows.map((receipt) => <article className="o14-history-row" key={receipt.id}>
            <div><strong>{receipt.receiptNumber}</strong><span>{receipt.orderNumber} · Invoice {receipt.supplierInvoiceNumber} · {new Date(`${receipt.receivedAt}T00:00:00`).toLocaleDateString()}</span></div>
            <strong>{currency(receipt.total)}</strong>
          </article>) : <p className="o14-muted">No receipts in the preview yet.</p>}
          {filteredOrders.some((order) => ['ordered', 'partially_received'].includes(order.status)) && <button type="button" className="primary-cta dark o14-receipt-cta" onClick={() => {
            const order = filteredOrders.find((item) => ['ordered', 'partially_received'].includes(item.status))
            if (order) setView('receipt', order.id)
          }}><PackageCheck className="icon" /> Receive an open order</button>}
        </section>
      ) : (
        <section className="o14-list-panel">
          <div className="o14-section-heading"><div><span className="o14-eyebrow">SUPPLIER PURCHASES</span><h3>{selectedSupplierId ? `Orders · ${DEMO_SUPPLIERS.find((supplier) => supplier.id === selectedSupplierId)?.name || 'Supplier'}` : 'Purchase order history'}</h3></div><span className="o14-count">{filteredOrders.length}</span></div>
          {filteredOrders.length ? filteredOrders.map((order) => (
            <article className="o14-order-card" key={order.id}>
              <div className="o14-order-heading"><div><strong>{order.orderNumber}</strong><span>{DEMO_SUPPLIERS.find((supplier) => supplier.id === order.supplierId)?.name} · {new Date(`${order.createdAt}T00:00:00`).toLocaleDateString()}</span></div>
                <span className={`o14-status-pill ${order.status === 'received' ? 'active' : 'pending'}`}>{order.status === 'submitted' ? 'Pending approval' : order.status.replace('_', ' ')}</span></div>
              <div className="o14-preview-line-list">{order.lines.map((line) => <div key={line.medicineName}><span>{line.medicineName}</span><strong>{line.receivedQuantity} / {line.orderedQuantity} received</strong></div>)}</div>
              <div className="o14-order-footer"><strong>{currency(order.total)}</strong><div>
                {['ordered', 'partially_received'].includes(order.status) && <button type="button" className="primary-cta dark" onClick={() => { setInvoiceNumber(''); setReceiptQuantity('1'); setView('receipt', order.id) }}><PackageCheck className="icon" /> Receive stock</button>}
                <button type="button" className="quiet-action" onClick={() => setView('receipts')}>Receipts ({order.receipts.length})</button>
              </div></div>
            </article>
          )) : <p className="o14-muted">No purchase orders for this supplier in the preview.</p>}
        </section>
      )}
      <aside className="o14-privacy-note"><LockKeyhole aria-hidden="true" /><p><strong>Preview is isolated.</strong><span>Sample order and receipt activity is not sent to your pharmacy or database.</span></p></aside>
    </section>
  )
}

function PharmacyPurchaseOrdersScreen({
  token,
  canApprove = true,
  apiFetch = ownerApiFetch,
  previewMode = false,
}: {
  token: string
  canApprove?: boolean
  apiFetch?: typeof ownerApiFetch
  previewMode?: boolean
}) {
  type DraftLine = { medicineId: string; orderedQuantity: string; quotedUnitCost: string }
  type ReceiptDraftLine = { quantity: string; batchNumber: string; expiryDate: string; unitCost: string }
  type PurchaseView = 'orders' | 'form' | 'detail' | 'receipt'
  const emptyDraftLine = (): DraftLine => ({ medicineId: '', orderedQuantity: '1', quotedUnitCost: '0' })
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const requestedView = searchParams.get('view')
  const pageView: PurchaseView = requestedView === 'form' || requestedView === 'detail' || requestedView === 'receipt'
    ? requestedView
    : 'orders'
  const orderIdValue = searchParams.get('orderId')
  const routeOrderId = orderIdValue && /^[1-9]\d*$/.test(orderIdValue) && Number.isSafeInteger(Number(orderIdValue))
    ? Number(orderIdValue)
    : null
  const filterValue = searchParams.get('filter')
  const orderFilter = filterValue === 'draft' || filterValue === 'received' ? filterValue : 'open'
  const setPage = (view: PurchaseView, orderId?: number) => {
    const nextParams = new URLSearchParams(searchParams)
    if (view === 'orders') {
      nextParams.delete('view')
      nextParams.delete('orderId')
      nextParams.delete('panel')
    } else {
      nextParams.set('view', view)
      if (orderId) nextParams.set('orderId', String(orderId))
      else nextParams.delete('orderId')
    }
    setSearchParams(nextParams)
  }
  const setOrderFilter = (filter: 'open' | 'draft' | 'received') => {
    const nextParams = new URLSearchParams(searchParams)
    nextParams.set('filter', filter)
    setSearchParams(nextParams)
  }
  const [today] = useState(() => new Date().toISOString().slice(0, 10))
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([])
  const [medicines, setMedicines] = useState<InventoryRecord[]>([])
  const [orders, setOrders] = useState<PurchaseOrderRecord[]>([])
  const [supplierId, setSupplierId] = useState(previewMode ? String(DEMO_SUPPLIERS[0].id) : '')
  const [draftLines, setDraftLines] = useState<DraftLine[]>(() => previewMode
    ? [{ medicineId: String(DEVELOPMENT_PREVIEW_INVENTORY[0].id), orderedQuantity: '48', quotedUnitCost: '12.50' }]
    : [emptyDraftLine()])
  const [editingOrderId, setEditingOrderId] = useState<number | null>(null)
  const [receiptLines, setReceiptLines] = useState<Record<number, ReceiptDraftLine>>({})
  const [orderSearch, setOrderSearch] = useState('')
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
        apiFetch('/api/owner/suppliers', token),
        apiFetch('/api/medicines', token),
        apiFetch('/api/owner/purchase-orders', token),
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
  }, [apiFetch, token])

  useEffect(() => { void loadData() }, [loadData])

  const resetDraft = () => {
    setEditingOrderId(null)
    setSupplierId('')
    setDraftLines([emptyDraftLine()])
  }

  const saveDraft = async (event: FormEvent<HTMLFormElement>, submitForReview = false) => {
    event.preventDefault()
    const quotedTotalCents = draftLines.reduce(
      (sum, line) => sum + Number(line.orderedQuantity) * Math.round(Number(line.quotedUnitCost) * 100),
      0,
    )
    if (!Number.isSafeInteger(quotedTotalCents) || quotedTotalCents > 999999999999) {
      setError('The purchase-order total exceeds the supported amount. Reduce quantities or quoted unit costs.')
      return
    }
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const response = await apiFetch(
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
      if (submitForReview) {
        setEditingOrderId(result.id)
        const submitResponse = await apiFetch(`/api/owner/purchase-orders/${result.id}/submit`, token, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        })
        const submittedOrder = await submitResponse.json()
        if (!submitResponse.ok) {
          await loadData()
          setError(submittedOrder.error || 'Draft saved, but it could not be submitted for owner review.')
          return
        }
      }
      resetDraft()
      setMessage(submitForReview
        ? `${result.orderNumber} submitted for owner review. Submission does not approve the order or receive stock.`
        : editingOrderId ? 'Draft purchase order updated.' : `Draft ${result.orderNumber} created.`)
      await loadData()
      setPage('orders')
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
    setMessage('')
    setPage('form', order.id)
  }

  const runAction = async (order: PurchaseOrderRecord, action: 'submit' | 'approve' | 'reject' | 'cancel') => {
    if ((action === 'approve' || action === 'reject') && !canApprove) {
      setError('Only an authorized pharmacy owner can decide a purchase order.')
      return
    }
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
      const response = await apiFetch(`/api/owner/purchase-orders/${order.id}/${action}`, token, {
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
    setPage('receipt', order.id)
  }

  const routeOrder = routeOrderId === null ? undefined : orders.find((order) => order.id === routeOrderId)
  const detailOrder = pageView === 'detail' ? routeOrder : undefined
  const receiptOrder = pageView === 'receipt' ? routeOrder : undefined
  const receiptEligible = Boolean(
    receiptOrder
    && ['ordered', 'partially_received'].includes(receiptOrder.status)
    && receiptOrder.approvalStatus === 'approved',
  )
  const receiptDraftFor = (line: PurchaseOrderLine): ReceiptDraftLine => receiptLines[line.id] ?? {
    quantity: '0',
    batchNumber: '',
    expiryDate: '',
    unitCost: String(line.quotedUnitCost),
  }
  const lowStockMedicines = medicines.filter((medicine) => medicine.stock <= medicine.reorderLevel)
  const receiptSubtotal = receiptOrder?.lines.reduce((sum, line) => {
    const draft = receiptDraftFor(line)
    return sum + (Number(draft?.quantity) || 0) * (Number(draft?.unitCost) || 0)
  }, 0) ?? 0
  const draftSubtotal = draftLines.reduce((sum, line) => {
    const lineTotal = Number(line.orderedQuantity) * Number(line.quotedUnitCost)
    return sum + (Number.isFinite(lineTotal) && lineTotal > 0 ? lineTotal : 0)
  }, 0)

  const submitReceipt = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!receiptOrder || !receiptEligible) {
      setError('This purchase order is not eligible for receiving. Refresh the order list and check its current status.')
      return
    }
    const invalidQuantityLine = receiptOrder.lines.find((line) => {
      const quantity = Number(receiptDraftFor(line).quantity)
      return !Number.isInteger(quantity) || quantity < 0 || quantity > line.remainingQuantity
    })
    if (invalidQuantityLine) {
      setError(`${invalidQuantityLine.medicineName} cannot exceed its remaining order quantity of ${invalidQuantityLine.remainingQuantity}.`)
      return
    }
    const lines = receiptOrder.lines
      .filter((line) => Number(receiptDraftFor(line).quantity) > 0)
      .map((line) => ({
        purchaseOrderItemId: line.id,
        quantity: Number(receiptDraftFor(line).quantity),
        batchNumber: receiptDraftFor(line).batchNumber.trim(),
        expiryDate: receiptDraftFor(line).expiryDate,
        unitCost: Number(receiptDraftFor(line).unitCost),
      }))
    if (lines.length === 0) {
      setError('Enter a received quantity for at least one purchase order item.')
      return
    }
    if (lines.some((line) => !line.batchNumber || !line.expiryDate || !Number.isFinite(line.unitCost) || line.unitCost < 0)) {
      setError('Add a batch number, valid expiry date, and valid unit cost for every received item.')
      return
    }
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const response = await apiFetch(`/api/owner/purchase-orders/${receiptOrder.id}/receive`, token, {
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
      setMessage(`${result.receiptNumber} recorded. Invoice reconciliation: ${result.order.receipts[0]?.reconciliationStatus || 'saved'}.`)
      await loadData()
      setPage('orders')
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
      const response = await apiFetch(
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

  const openOrders = orders.filter((order) => ['submitted', 'ordered', 'partially_received'].includes(order.status))
  const closedOrders = orders.filter((order) => order.status === 'cancelled')
  const ordersForFilter = orderFilter === 'draft'
    ? orders.filter((order) => order.status === 'draft')
    : orderFilter === 'received'
      ? orders.filter((order) => order.status === 'received')
      : openOrders
  const normalizedOrderSearch = orderSearch.trim().toLocaleLowerCase()
  const visibleOrders = ordersForFilter.filter((order) => (
    !normalizedOrderSearch
    || order.orderNumber.toLocaleLowerCase().includes(normalizedOrderSearch)
    || order.supplierName.toLocaleLowerCase().includes(normalizedOrderSearch)
  ))
  const visibleClosedOrders = closedOrders.filter((order) => (
    !normalizedOrderSearch
    || order.orderNumber.toLocaleLowerCase().includes(normalizedOrderSearch)
    || order.supplierName.toLocaleLowerCase().includes(normalizedOrderSearch)
  ))
  const orderStatusLabel = (order: PurchaseOrderRecord) => {
    if (order.status === 'submitted') return 'Awaiting approval'
    if (order.status === 'ordered') return 'Approved'
    if (order.status === 'partially_received') return 'Partially received'
    return order.status.replaceAll('_', ' ')
  }
  const orderProgress = (order: PurchaseOrderRecord) => {
    const ordered = order.lines.reduce((sum, line) => sum + line.orderedQuantity, 0)
    const received = order.lines.reduce((sum, line) => sum + line.receivedQuantity, 0)
    return { ordered, received, percent: ordered > 0 ? Math.min(100, (received / ordered) * 100) : 0 }
  }
  const renderOrderCard = (order: PurchaseOrderRecord) => {
    const progress = orderProgress(order)
    const orderValue = order.lines.reduce((sum, line) => sum + line.orderedQuantity * line.quotedUnitCost, 0)
    return <article className="purchase-order-card o15-order-card" key={order.id}>
      <div className="o15-order-heading">
        <div>
          <div className="o15-order-title">
            <h5>{order.orderNumber}</h5>
            <span className={`o15-status-pill ${order.status}`}>{orderStatusLabel(order)}</span>
          </div>
          <p>{order.supplierName} · {new Date(order.createdAt).toLocaleDateString()}</p>
        </div>
        <strong className="o15-order-value">₹{orderValue.toFixed(2)}</strong>
      </div>
      {order.lines.length > 0 && <div className="o15-order-progress">
        <div><span>Received quantities</span><strong>{progress.received} / {progress.ordered}</strong></div>
        <div className="o15-progress-track" role="progressbar" aria-label={`${progress.received} of ${progress.ordered} units received`} aria-valuenow={progress.received} aria-valuemin={0} aria-valuemax={progress.ordered}>
          <span style={{ width: `${progress.percent}%` }} />
        </div>
      </div>}
      <div className="o15-order-lines">
        {order.lines.map((line) => <p key={line.id}>
          <span>{line.medicineName} <small>× {line.orderedQuantity}</small></span>
          <strong>{line.receivedQuantity}/{line.orderedQuantity} received</strong>
        </p>)}
      </div>
      {order.rejectionReason && <p className="purchase-rejection">Decision note: {order.rejectionReason}</p>}
      <div className="purchase-order-actions o15-card-actions">
        <button type="button" className="quiet-action" onClick={() => setPage('detail', order.id)}>View details</button>
        {order.status === 'draft' && <>
          <button type="button" className="quiet-action" onClick={() => editDraft(order)}><Pencil className="icon" /> Edit draft</button>
          <button type="button" className="primary-cta dark" disabled={saving} onClick={() => void runAction(order, 'submit')}>Submit for approval</button>
        </>}
        {['ordered', 'partially_received'].includes(order.status) && order.approvalStatus === 'approved' && (
          <button type="button" className="primary-cta dark" disabled={saving} onClick={() => startReceipt(order)}>Record receipt</button>
        )}
      </div>
    </article>
  }

  return (
    <section className="purchase-workspace o15-workspace">
      <div className="pharmacy-page-heading">
        <div>
          <span className="o15-eyebrow">PHARMACY WORKSPACE</span>
          <h3>{pageView === 'receipt' ? 'Receive purchase stock' : pageView === 'form' ? 'Purchase order form' : pageView === 'detail' ? 'Purchase order details' : 'Purchase orders'}</h3>
          <p>{pageView === 'receipt'
            ? 'Record the supplier invoice and receive eligible quantities into traceable stock batches.'
            : pageView === 'form'
              ? 'Create a draft from your active suppliers and pharmacy medicines.'
              : pageView === 'detail'
                ? 'Review ordered and received quantities, approval history, and available next actions.'
                : 'Track drafts, owner decisions, approved orders, and received stock.'}</p>
        </div>
        {pageView === 'orders' && <button type="button" className="primary-cta dark o15-new-order" onClick={() => {
          resetDraft()
          setError('')
          setMessage('')
          setPage('form')
        }}><Plus className="icon" /> New purchase order</button>}
      </div>
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      {message && <p className="verification-success" role="status">{message}</p>}
      {pageView === 'form' && <form className="purchase-form" onSubmit={(event) => {
        const submitter = event.nativeEvent instanceof SubmitEvent ? event.nativeEvent.submitter : null
        void saveDraft(event, submitter?.getAttribute('data-submit-intent') === 'review')
      }}>
        <div className="o15-subscreen-heading">
          <div><h4>{editingOrderId ? `Edit draft ${orders.find((order) => order.id === editingOrderId)?.orderNumber || ''}` : 'Create purchase draft'}</h4><p>Purchase orders stay in draft until submitted for approval.</p></div>
          <button type="button" className="quiet-action" onClick={() => { resetDraft(); setPage('orders') }}>Back to orders</button>
        </div>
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
              <label>Quoted unit cost (₹)<input type="number" min="0" max="9999999999.99" step="0.01" required value={line.quotedUnitCost} onChange={(event) => setDraftLines((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, quotedUnitCost: event.target.value } : item))} /></label>
              {draftLines.length > 1 && <button type="button" className="quiet-action danger-action" aria-label="Remove purchase line" onClick={() => setDraftLines((items) => items.filter((_, itemIndex) => itemIndex !== index))}><X className="icon" /></button>}
            </div>
          ))}
        </div>
        <div className="o27-order-total" aria-live="polite">
          <span>Subtotal <strong>₹{draftSubtotal.toFixed(2)}</strong></span>
          <span>Estimated total <strong>₹{draftSubtotal.toFixed(2)}</strong></span>
          <small>Based on the quoted unit costs and quantities; supplier taxes or other charges are not included.</small>
        </div>
        <p className="o27-review-note">Saving keeps this purchase order as a draft. Submitting sends it to the pharmacy owner for a separate approval decision; no stock is received by submission.</p>
        <div className="purchase-form-actions">
          <button type="button" className="quiet-action" disabled={draftLines.length >= 100} onClick={() => setDraftLines((items) => [...items, emptyDraftLine()])}><Plus className="icon" /> Add line item</button>
          {editingOrderId !== null && <button type="button" className="quiet-action" onClick={() => { resetDraft(); setPage('orders') }}>Cancel edit</button>}
          <button className="quiet-action" type="submit" disabled={saving || !suppliers.some((supplier) => supplier.isActive)}>{saving ? 'Saving…' : 'Save draft'}</button>
          <button className="primary-cta dark" type="submit" data-submit-intent="review" disabled={saving || !suppliers.some((supplier) => supplier.isActive)}>{saving ? 'Submitting…' : 'Submit for review'}</button>
        </div>
      </form>}

      {pageView === 'receipt' && loading && <p className="inventory-note">Loading purchase order…</p>}
      {pageView === 'receipt' && !loading && (!receiptOrder || !receiptEligible) && (
        <section className="purchase-form o15-unavailable">
          <h4>Stock receipt unavailable</h4>
          <p>{receiptOrder
            ? `${receiptOrder.orderNumber} is ${orderStatusLabel(receiptOrder)} and cannot receive stock in its current state.`
            : 'This purchase order could not be found in your pharmacy account.'}</p>
          <button type="button" className="quiet-action" onClick={() => setPage('orders')}>Back to purchase orders</button>
        </section>
      )}
      {pageView === 'receipt' && receiptOrder && receiptEligible && (
        <form className="purchase-form receipt-form" onSubmit={(event) => void submitReceipt(event)}>
          <div className="o16-order-summary">
            <div className="purchase-form-title"><h4>{receiptOrder.orderNumber}</h4><span className="o15-status-pill ordered">Approved for receiving</span></div>
            <p>{receiptOrder.supplierName}{receiptOrder.supplierPhone ? ` · ${receiptOrder.supplierPhone}` : ''}</p>
            <div className="o16-quantity-summary">
              {(() => {
                const progress = orderProgress(receiptOrder)
                return <strong>{progress.received} <span>received</span> / {progress.ordered} <span>ordered</span></strong>
              })()}
              <span>{receiptOrder.lines.filter((line) => line.remainingQuantity > 0).length} item lines outstanding</span>
            </div>
          </div>
          <div className="purchase-form-grid">
            <label>Supplier invoice number<input required maxLength={120} value={receiptInvoice.supplierInvoiceNumber} onChange={(event) => setReceiptInvoice({ ...receiptInvoice, supplierInvoiceNumber: event.target.value })} /></label>
            <label>Invoice date<input type="date" required max={today} value={receiptInvoice.supplierInvoiceDate} onChange={(event) => setReceiptInvoice({ ...receiptInvoice, supplierInvoiceDate: event.target.value })} /></label>
            <label>Invoice total (₹)<input type="number" min="0" step="0.01" value={receiptInvoice.supplierInvoiceTotal} placeholder={receiptSubtotal.toFixed(2)} onChange={(event) => setReceiptInvoice({ ...receiptInvoice, supplierInvoiceTotal: event.target.value })} /></label>
            <label>Other charges (₹)<input type="number" min="0" step="0.01" value={receiptInvoice.otherCharges} onChange={(event) => setReceiptInvoice({ ...receiptInvoice, otherCharges: event.target.value })} /></label>
            <label className="purchase-form-wide">Reconciliation note<textarea maxLength={500} value={receiptInvoice.reconciliationNote} onChange={(event) => setReceiptInvoice({ ...receiptInvoice, reconciliationNote: event.target.value })} placeholder="Optional tax, freight, or invoice variance note" /></label>
          </div>
          <div className="purchase-draft-lines">
            {receiptOrder.lines.map((line) => {
              const draft = receiptDraftFor(line)
              if (line.remainingQuantity === 0) {
                return <div className="purchase-receipt-line o16-completed-line" key={line.id}>
                  <strong>{line.medicineName}<small>Ordered {line.orderedQuantity} · fully received</small></strong>
                  <span className="o16-line-complete">Received in full</span>
                </div>
              }
              return <div className="purchase-receipt-line" key={line.id}>
                <strong>{line.medicineName}<small>Ordered {line.orderedQuantity} · received {line.receivedQuantity} · remaining {line.remainingQuantity}</small></strong>
                <label>Receive quantity<input type="number" min="0" max={line.remainingQuantity} step="1" value={draft.quantity} onChange={(event) => setReceiptLines((items) => ({ ...items, [line.id]: { ...receiptDraftFor(line), quantity: event.target.value } }))} /></label>
                <label>Batch number<input maxLength={100} required={Number(draft.quantity) > 0} value={draft.batchNumber} onChange={(event) => setReceiptLines((items) => ({ ...items, [line.id]: { ...receiptDraftFor(line), batchNumber: event.target.value } }))} /></label>
                <label>Expiry date<input type="date" min={today} required={Number(draft.quantity) > 0} value={draft.expiryDate} onChange={(event) => setReceiptLines((items) => ({ ...items, [line.id]: { ...receiptDraftFor(line), expiryDate: event.target.value } }))} /></label>
                <label>Actual unit cost (₹)<input type="number" min="0" step="0.01" required={Number(draft.quantity) > 0} value={draft.unitCost} onChange={(event) => setReceiptLines((items) => ({ ...items, [line.id]: { ...receiptDraftFor(line), unitCost: event.target.value } }))} /></label>
              </div>
            })}
          </div>
          <div className="o16-receipt-total"><span>Items subtotal</span><strong>₹{receiptSubtotal.toFixed(2)}</strong><small>Invoice total defaults to this subtotal plus other charges when left blank.</small></div>
          <div className="purchase-form-actions"><button type="button" className="quiet-action" onClick={() => setPage('orders')}>Back to orders</button><button type="submit" className="primary-cta dark" disabled={saving || !receiptEligible}>{saving ? 'Recording…' : 'Record receipt & update stock'}</button></div>
          <small>The server rechecks the approved state and remaining quantities. Each receipt creates an auditable stock batch and movement.</small>
        </form>
      )}

      {pageView === 'detail' && (loading
        ? <p className="inventory-note">Loading purchase order…</p>
        : !detailOrder
          ? <section className="purchase-form o15-unavailable"><h4>Purchase order not found</h4><p>This order is not available in the current pharmacy account.</p><button type="button" className="quiet-action" onClick={() => setPage('orders')}>Back to purchase orders</button></section>
          : <section className="purchase-form o15-detail-panel">
            <div className="o15-subscreen-heading">
              <div>
                <h4>{detailOrder.orderNumber}</h4>
                <p>{detailOrder.supplierName} · created {new Date(detailOrder.createdAt).toLocaleDateString()}</p>
              </div>
              <button type="button" className="quiet-action" onClick={() => setPage('orders')}>Back to orders</button>
            </div>
            <div className="o15-detail-status">
              <span className={`o15-status-pill ${detailOrder.status}`}>{orderStatusLabel(detailOrder)}</span>
              <span>Approval: {detailOrder.approvalStatus.replaceAll('_', ' ')}</span>
              {detailOrder.submittedAt && <span>Submitted {new Date(detailOrder.submittedAt).toLocaleDateString()}</span>}
              {detailOrder.approvedAt && <span>Decision {new Date(detailOrder.approvedAt).toLocaleDateString()}</span>}
            </div>
            <div className="o15-detail-lines">
              <h5>Ordered items</h5>
              {detailOrder.lines.map((line) => <article key={line.id}>
                <div><strong>{line.medicineName}</strong><small>₹{line.quotedUnitCost.toFixed(2)} quoted unit cost</small></div>
                <div><strong>{line.receivedQuantity} / {line.orderedQuantity}</strong><small>{line.remainingQuantity} remaining</small></div>
                <button type="button" className="quiet-action" onClick={() => navigate(`/dashboard/medicines?view=batches&medicineId=${line.medicineId}`)}>View batches</button>
              </article>)}
            </div>
            {detailOrder.rejectionReason && <p className="purchase-rejection">Decision note: {detailOrder.rejectionReason}</p>}
            {detailOrder.status === 'submitted' && canApprove && <div className="o15-owner-decision">
              <div><strong>Owner decision</strong><span>Review the order and confirm approval or record a rejection reason.</span></div>
              <button type="button" className="primary-cta dark" disabled={saving} onClick={() => void runAction(detailOrder, 'approve')}>Approve order</button>
              <button type="button" className="quiet-action danger-action" disabled={saving} onClick={() => void runAction(detailOrder, 'reject')}>Reject order</button>
            </div>}
            {detailOrder.status === 'submitted' && !canApprove && <p className="o15-owner-pending">This purchase order is awaiting an owner decision.</p>}
            <div className="purchase-order-actions o15-detail-actions">
              {detailOrder.status === 'draft' && <>
                <button type="button" className="quiet-action" onClick={() => editDraft(detailOrder)}><Pencil className="icon" /> Edit draft</button>
                <button type="button" className="primary-cta dark" disabled={saving} onClick={() => void runAction(detailOrder, 'submit')}>Submit for approval</button>
              </>}
              {['ordered', 'partially_received'].includes(detailOrder.status) && detailOrder.approvalStatus === 'approved' && (
                <button type="button" className="primary-cta dark" onClick={() => startReceipt(detailOrder)}>Record receipt</button>
              )}
              {canApprove && ['draft', 'submitted', 'ordered'].includes(detailOrder.status) && (
                <button type="button" className="quiet-action danger-action" disabled={saving} onClick={() => void runAction(detailOrder, 'cancel')}>Cancel order</button>
              )}
            </div>
            {detailOrder.receipts.length > 0 && <section className="o15-receipt-history">
              <h5>Purchase receipts</h5>
              {detailOrder.receipts.map((receipt) => <details className="purchase-receipt-summary" key={receipt.id}>
                <summary>{receipt.receiptNumber} · invoice {receipt.supplierInvoiceNumber} · {receipt.reconciliationStatus} · variance ₹{receipt.reconciliationVariance.toFixed(2)}</summary>
                <p>Invoice date {receipt.supplierInvoiceDate} · total ₹{receipt.supplierInvoiceTotal.toFixed(2)} · item subtotal ₹{receipt.itemSubtotal.toFixed(2)} · other charges ₹{receipt.otherCharges.toFixed(2)}</p>
                {receipt.reconciliationNote && <p>Note: {receipt.reconciliationNote}</p>}
                {receipt.lines.map((line) => <p key={line.id}>{line.medicineName} · batch {line.batchNumber} · {line.quantity} · expires {line.expiryDate || 'not recorded'} · ₹{line.unitCost.toFixed(2)}</p>)}
                <button type="button" className="quiet-action" onClick={() => startCorrection(detailOrder.id, receipt)}>Correct receipt</button>
                {correctionReceipt?.receiptId === receipt.id && correctionReceipt.orderId === detailOrder.id && (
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
            </section>}
          </section>)}

      {pageView === 'orders' && <>
        <div className="o15-order-toolbar">
          <div className="o15-order-tabs" role="tablist" aria-label="Purchase order status">
            <button type="button" role="tab" aria-selected={orderFilter === 'open'} className={orderFilter === 'open' ? 'selected' : ''} onClick={() => setOrderFilter('open')}>Open <span>{openOrders.length}</span></button>
            <button type="button" role="tab" aria-selected={orderFilter === 'draft'} className={orderFilter === 'draft' ? 'selected' : ''} onClick={() => setOrderFilter('draft')}>Drafts <span>{orders.filter((order) => order.status === 'draft').length}</span></button>
            <button type="button" role="tab" aria-selected={orderFilter === 'received'} className={orderFilter === 'received' ? 'selected' : ''} onClick={() => setOrderFilter('received')}>Received <span>{orders.filter((order) => order.status === 'received').length}</span></button>
          </div>
          <label className="o15-order-search">
            <span>Search purchase orders</span>
            <input type="search" value={orderSearch} onChange={(event) => setOrderSearch(event.target.value)} placeholder="Order number or supplier" />
          </label>
        </div>
        <section className="purchase-list-panel o15-list-panel">
          <div className="o15-list-heading">
            <div><h4>{orderFilter === 'open' ? 'Open purchase orders' : orderFilter === 'draft' ? 'Draft purchase orders' : 'Received purchase orders'}</h4><p>{orderFilter === 'open' ? 'Submitted for approval or approved and awaiting receipt.' : orderFilter === 'draft' ? 'Orders being prepared before submission.' : 'Orders fully received into inventory.'}</p></div>
            <button type="button" className="quiet-action" disabled={loading} onClick={() => void loadData()}>{loading ? 'Refreshing…' : 'Refresh'}</button>
          </div>
          {loading ? <p className="inventory-note">Loading purchase orders…</p> : visibleOrders.length
            ? <div className="o15-order-list">{visibleOrders.map(renderOrderCard)}</div>
            : <div className="o15-empty-state"><strong>{ordersForFilter.length ? 'No matching purchase orders' : 'Nothing here yet'}</strong><p>{ordersForFilter.length ? 'Try another supplier or order number.' : orderFilter === 'draft' ? 'Create a purchase draft to get started.' : orderFilter === 'received' ? 'Completed receipts will appear here.' : 'Submitted and approved orders will appear here.'}</p></div>}
        </section>
        {orderFilter === 'open' && visibleClosedOrders.length > 0 && <details className="o15-closed-orders">
          <summary>Cancelled or rejected <span>{visibleClosedOrders.length}</span></summary>
          <div className="o15-order-list">{visibleClosedOrders.map(renderOrderCard)}</div>
        </details>}
      </>}
    </section>
  )
}

function MarketplaceSettingsScreen({
  token,
  onPharmacyNameChange,
}: {
  token: string
  onPharmacyNameChange: (name: string) => void
}) {
  const [form, setForm] = useState({
    name: '',
    latitude: '',
    longitude: '',
    deliveryFee: '',
    deliveryAvailable: false,
    pickupAvailable: true,
  })
  const [savedForm, setSavedForm] = useState<typeof form | null>(null)
  const [editing, setEditing] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [locating, setLocating] = useState(false)
  const [upiQrFile, setUpiQrFile] = useState<File | null>(null)
  const [upiQrAvailable, setUpiQrAvailable] = useState(false)
  const [upiQrUploadsEnabled, setUpiQrUploadsEnabled] = useState(false)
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
        const loadedForm = {
          name: result.name,
          latitude: result.latitude === null ? '' : String(result.latitude),
          longitude: result.longitude === null ? '' : String(result.longitude),
          deliveryFee: result.deliveryFee === '' ? '' : String(result.deliveryFee),
          deliveryAvailable: typeof result.deliveryAvailable === 'boolean'
            ? result.deliveryAvailable
            : result.deliveryFee !== '' && result.deliveryFee !== null,
          pickupAvailable: result.pickupAvailable,
        }
        if (!cancelled) setForm(loadedForm)
        if (!cancelled) setSavedForm(loadedForm)
        if (!cancelled) setEditing(false)
        if (!cancelled) setUpiQrAvailable(result.upiQrAvailable === true)
        if (!cancelled) setUpiQrUploadsEnabled(result.upiQrUploadsEnabled === true)
      } catch (requestError) {
        if (!cancelled) setError(requestError instanceof Error ? requestError.message : 'Could not load marketplace settings.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void loadSettings()
    return () => { cancelled = true }
  }, [token])

  const capturePharmacyLocation = async () => {
    setError('')
    setMessage('')
    if (!window.isSecureContext) {
      setError('Location access requires a secure connection (HTTPS) or localhost. Open the pharmacy site using its secure URL.')
      return
    }
    if (!navigator.geolocation) {
      setError('This browser does not provide location access. Check browser permissions or enter the coordinates manually.')
      return
    }

    const requestPosition = (options: PositionOptions) =>
      new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, options)
      })

    setLocating(true)
    try {
      let position: GeolocationPosition
      try {
        position = await requestPosition({ enableHighAccuracy: true, timeout: 15000, maximumAge: 0 })
      } catch (locationError) {
        const canRetryWithApproximateLocation = isGeolocationPositionError(locationError) &&
          (locationError.code === locationError.POSITION_UNAVAILABLE ||
            locationError.code === locationError.TIMEOUT)
        if (!canRetryWithApproximateLocation) throw locationError
        position = await requestPosition({ enableHighAccuracy: false, timeout: 10000, maximumAge: 30000 })
      }

      const { latitude, longitude, accuracy } = position.coords
      if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
          !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
        setError('Your device returned invalid coordinates. Try again or enter them manually.')
        return
      }

      setForm((current) => ({
        ...current,
        latitude: String(latitude),
        longitude: String(longitude),
      }))
      const accuracyMessage = Number.isFinite(accuracy) && accuracy >= 0
        ? ` (device accuracy about ${Math.round(accuracy)} m)`
        : ''
      setMessage(`GPS coordinates added${accuracyMessage}. Review them and save to apply.`)
    } catch (locationError) {
      if (isGeolocationPositionError(locationError)) {
        setError(locationError.code === locationError.PERMISSION_DENIED
          ? 'Location permission was denied. Allow location for this site in your browser and device settings, then try again or enter coordinates manually.'
          : geolocationErrorMessage(locationError))
      } else {
        setError('Could not read your current location. Check browser permissions, try again, or enter coordinates manually.')
      }
    } finally {
      setLocating(false)
    }
  }

  const saveSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    setMessage('')
    if (!form.name.trim()) {
      setSaving(false)
      setError('Enter your pharmacy display name.')
      return
    }
    if (form.deliveryAvailable && !form.deliveryFee.trim()) {
      setSaving(false)
      setError('Enter a delivery fee before enabling delivery. Use 0 for free delivery.')
      return
    }
    try {
      const submittedForm = { ...form, name: form.name.trim() }
      const response = await ownerApiFetch('/api/owner/marketplace-settings', token, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name.trim(),
          latitude: form.latitude.trim() ? Number(form.latitude) : null,
          longitude: form.longitude.trim() ? Number(form.longitude) : null,
          deliveryFee: form.deliveryFee.trim() ? Number(form.deliveryFee) : null,
          deliveryAvailable: form.deliveryAvailable,
          pickupAvailable: form.pickupAvailable,
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not save marketplace settings.')
      if (typeof result.name === 'string') {
        submittedForm.name = result.name
        onPharmacyNameChange(result.name)
      }
      setForm(submittedForm)
      setSavedForm(submittedForm)
      setEditing(false)
      setMessage('Settings saved.')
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
      setUpiQrMessage('UPI QR saved.')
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
      setUpiQrMessage('UPI QR removed.')
    } catch (requestError) {
      setUpiQrError(requestError instanceof Error ? requestError.message : 'Could not remove your UPI QR image.')
    } finally {
      setUpiQrSaving(false)
    }
  }

  const cancelEditing = () => {
    if (savedForm) setForm(savedForm)
    setEditing(false)
    setError('')
    setMessage('')
  }

  return (
    <section className="marketplace-settings-panel">
      <div className="pharmacy-page-heading marketplace-settings-heading">
        <h3>Pharmacy settings</h3>
        {!loading && savedForm && !editing && (
          <button type="button" className="marketplace-settings-edit" aria-label="Edit pharmacy settings" onClick={() => { setEditing(true); setMessage('') }}>
            <Pencil className="icon" aria-hidden="true" /> Edit
          </button>
        )}
      </div>
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      {message && <p className="verification-success" role="status">{message}</p>}
      {loading ? <p className="inventory-note">Loading marketplace settings…</p> : (
        <>
          {!editing && savedForm ? (
            <dl className="marketplace-settings-summary">
              <div><dt>Pharmacy display name</dt><dd>{savedForm.name}</dd></div>
              <div><dt>Delivery</dt><dd>{savedForm.deliveryAvailable ? `Enabled · ₹${savedForm.deliveryFee || '0.00'} fee` : 'Disabled'}</dd></div>
              <div><dt>Pickup</dt><dd>{savedForm.pickupAvailable ? 'Enabled' : 'Disabled'}</dd></div>
              <div><dt>Coordinates</dt><dd>{savedForm.latitude && savedForm.longitude ? `${savedForm.latitude}, ${savedForm.longitude}` : 'Not set'}</dd></div>
            </dl>
          ) : (
          <form className="marketplace-settings-form" onSubmit={(event) => void saveSettings(event)}>
            <label>Pharmacy display name
              <input required minLength={2} maxLength={120} value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} />
            </label>
            <label className="marketplace-pickup-toggle">
              <input type="checkbox" checked={form.deliveryAvailable} onChange={(event) => setForm((current) => ({ ...current, deliveryAvailable: event.target.checked }))} />
              <span><strong>Delivery enabled</strong><small>Allow customers to place delivery orders</small></span>
            </label>
            <label className="marketplace-pickup-toggle">
              <input type="checkbox" checked={form.pickupAvailable} onChange={(event) => setForm((current) => ({ ...current, pickupAvailable: event.target.checked }))} />
              <span><strong>Pickup enabled</strong><small>Allow customers to collect orders from this pharmacy</small></span>
            </label>
            <label>Delivery fee (₹)
              <input type="number" min="0" max="100000" step="0.01" placeholder={form.deliveryAvailable ? '0.00' : 'Optional while delivery is disabled'} value={form.deliveryFee} onChange={(event) => setForm((current) => ({ ...current, deliveryFee: event.target.value }))} />
            </label>
            <div className="marketplace-coordinate-note">Optional. Used for approximate straight-line distance only.</div>
            <div className="marketplace-location-action">
              <button type="button" className="quiet-action" disabled={locating || saving} onClick={capturePharmacyLocation}>
                <MapPin className="icon" /> {locating ? 'Getting location…' : 'Use current location'}
              </button>
              <small>Adds GPS coordinates only, not a street address.</small>
            </div>
            <label>Latitude
              <input type="number" min="-90" max="90" step="any" placeholder="Optional" value={form.latitude} onChange={(event) => setForm((current) => ({ ...current, latitude: event.target.value }))} />
            </label>
            <label>Longitude
              <input type="number" min="-180" max="180" step="any" placeholder="Optional" value={form.longitude} onChange={(event) => setForm((current) => ({ ...current, longitude: event.target.value }))} />
            </label>
            <div className="marketplace-settings-actions">
              <button type="submit" className="accept-action" disabled={saving}>{saving ? 'Saving…' : 'Save settings'}</button>
              {savedForm && <button type="button" className="quiet-action" disabled={saving} onClick={cancelEditing}>Cancel</button>}
            </div>
          </form>
          )}
          <section className="marketplace-upi-settings">
            <div>
              <h4>UPI QR code</h4>
              <p>This QR does not confirm payment; UPI orders remain pending.</p>
            </div>
            <label>
              UPI QR image (PNG, JPEG, or WebP; max 1 MB)
              <input
                ref={upiQrFileInput}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={!upiQrUploadsEnabled || upiQrSaving}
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
            {!upiQrUploadsEnabled && (
              <p className="marketplace-upi-status" role="status">
                {error
                  ? 'QR uploads are unavailable because secure scanning could not be verified.'
                  : 'QR uploads require malware scanning to be enabled.'}
              </p>
            )}
            <p className="marketplace-upi-status">{upiQrAvailable ? 'A UPI QR is saved for your pharmacy.' : 'No UPI QR has been added.'}{upiQrFile ? ` Selected: ${upiQrFile.name}` : ''}</p>
            {upiQrError && <p className="owner-form-error" role="alert">{upiQrError}</p>}
            {upiQrMessage && <p className="verification-success" role="status">{upiQrMessage}</p>}
            <div className="marketplace-upi-actions">
              <button type="button" className="accept-action" disabled={!upiQrUploadsEnabled || upiQrSaving || !upiQrFile} onClick={() => void uploadUpiQr()}>{upiQrSaving ? 'Saving…' : 'Save UPI QR'}</button>
              {upiQrAvailable && <button type="button" className="quiet-action" disabled={upiQrSaving} onClick={() => void removeUpiQr()}>Remove QR</button>}
            </div>
          </section>
        </>
      )}
    </section>
  )
}

function PharmacyVerificationScreen({
  token,
  verificationData,
  verificationStatusError,
  onRefreshVerificationStatus,
}: {
  token: string
  verificationData: OwnerVerificationData | null
  verificationStatusError: string
  onRefreshVerificationStatus: () => Promise<boolean>
}) {
  const navigate = useNavigate()
  const [form, setForm] = useState({
    registrationNumber: '',
    licenseNumber: '',
    licenseExpiryDate: '',
    authorizedPharmacistName: '',
    authorizedPharmacistRegistration: '',
  })
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const evidenceUploadAvailable = verificationData?.evidenceUploadAvailable ?? false
  const evidenceUploadBlocker = verificationData?.evidenceUploadBlocker || ''
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setMessage('')
    setError('')
    if (!evidenceUploadAvailable) {
      setError(evidenceUploadBlocker || 'Secure evidence upload is unavailable.')
      return
    }
    if (!evidenceFile) {
      setError('Choose a PDF, JPEG, or PNG evidence document.')
      return
    }
    const formData = new FormData()
    for (const [field, value] of Object.entries(form)) formData.set(field, value)
    formData.set('file', evidenceFile)
    setSaving(true)
    try {
      const response = await ownerApiFetch('/api/owner/pharmacy/onboard', token, { method: 'POST', body: formData })
      const result = await response.json() as { error?: string; submittedAt?: string }
      if (!response.ok) throw new Error(result.error || 'Could not submit verification.')
      setMessage(`Application submitted on ${result.submittedAt ? new Date(result.submittedAt).toLocaleString() : 'the server-confirmed time'}. An administrator will review your evidence.`)
      void onRefreshVerificationStatus()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not submit verification.')
    } finally {
      setSaving(false)
    }
  }
  if (!verificationData) {
    return (
      <section className="verification-panel verification-status-loading">
        {verificationStatusError
          ? <>
              <p className="owner-form-error" role="alert">Could not load your pharmacy verification status: {verificationStatusError}</p>
              <button type="button" className="quiet-action" onClick={() => void onRefreshVerificationStatus()}>Try again</button>
            </>
          : <p className="inventory-note" role="status">Checking your current pharmacy verification status…</p>}
      </section>
    )
  }

  const approvalStatus = verificationData.pharmacy.approvalStatus
  const reviewedAt = verificationData.review?.reviewedAt
  const reviewedDate = reviewedAt && !Number.isNaN(Date.parse(reviewedAt))
    ? new Date(reviewedAt).toLocaleDateString()
    : 'Approval confirmed'
  if (approvalStatus === 'approved') {
    return (
      <section className="verification-panel verification-approved-panel">
        <header className="verification-approved-hero">
          <span className="verification-approved-icon"><ShieldCheck aria-hidden="true" /></span>
          <div className="verification-approved-copy">
            <span className="verification-approved-eyebrow">ADMIN VERIFIED</span>
            <h3>You’re an approved Pharma Plus pharmacy</h3>
            <p>Your verification is complete. Your pharmacy is now eligible to appear to customers, and your active medicine listings can be discovered on the customer page.</p>
          </div>
          <span className="verification-approved-badge"><CircleCheck aria-hidden="true" /> Verified</span>
        </header>
        <dl className="verification-approved-details">
          <div><dt>Pharmacy</dt><dd>{verificationData.pharmacy.name}</dd></div>
          <div><dt>Admin decision</dt><dd>Approved</dd></div>
          <div><dt>Reviewed</dt><dd>{reviewedDate}</dd></div>
        </dl>
        <section className="verification-approved-next-steps">
          <div>
            <h4>Help customers find your pharmacy</h4>
            <p>Keep your profile accurate and add active, in-stock medicine listings. Only eligible listings appear to customers.</p>
          </div>
          <ul>
            <li><CircleCheck aria-hidden="true" /> Add medicines and keep their details up to date</li>
            <li><CircleCheck aria-hidden="true" /> Maintain sellable stock so products remain available</li>
            <li><CircleCheck aria-hidden="true" /> Review pickup, delivery, and pharmacy settings</li>
          </ul>
          <div className="verification-approved-actions">
            <button type="button" className="primary-cta dark" onClick={() => navigate('/dashboard/medicines?view=add')}>Add medicines</button>
            <button type="button" className="quiet-action" onClick={() => navigate('/dashboard/application-status')}>View approval details</button>
          </div>
        </section>
      </section>
    )
  }

  const submittedAt = verificationData.application.submittedAt
  if (approvalStatus === 'pending' && submittedAt) {
    const submittedDate = Number.isNaN(Date.parse(submittedAt))
      ? submittedAt
      : new Date(submittedAt).toLocaleDateString()
    return (
      <section className="verification-panel verification-pending-panel">
        <div className="verification-pending-mark"><Clock3 aria-hidden="true" /></div>
        <span className="verification-approved-eyebrow">VERIFICATION IN REVIEW</span>
        <h3>Your application has been submitted</h3>
        <p>We received your verification on <strong>{submittedDate}</strong>. Your pharmacy will become visible to customers after an administrator approves it.</p>
        <div className="verification-approved-actions">
          <button type="button" className="quiet-action" onClick={() => navigate('/dashboard/application-status')}>Track application status</button>
          <button type="button" className="quiet-action" onClick={() => void onRefreshVerificationStatus()}>Refresh status</button>
        </div>
        {verificationStatusError && <p className="owner-form-error" role="alert">Status refresh failed: {verificationStatusError}</p>}
      </section>
    )
  }

  return (
    <section className="verification-panel">
      <div className="pharmacy-page-heading"><div><h3>{approvalStatus === 'rejected' || approvalStatus === 'revoked' ? 'Update pharmacy verification' : 'Submit pharmacy verification'}</h3><p>Provide current license details and a secure evidence document. Marketplace access remains disabled until an authorized administrator approves the application. Prescription review stays restricted to the verified pharmacist.</p></div></div>
      {(approvalStatus === 'rejected' || approvalStatus === 'revoked') && verificationData.pharmacy.rejectionReason && (
        <p className="owner-form-error" role="alert">Administrator review note: {verificationData.pharmacy.rejectionReason}</p>
      )}
      {verificationStatusError && <p className="owner-form-error" role="alert">Could not refresh verification status: {verificationStatusError}</p>}
      {evidenceUploadAvailable
        ? <p className="admin-notice"><ShieldCheck className="icon" />Encrypted private storage and malware scanning are available.</p>
        : <p className="admin-blocker"><ShieldCheck className="icon" />{evidenceUploadBlocker || 'Secure evidence upload is unavailable.'}</p>}
      {message && <p className="verification-success">{message}</p>}
      {error && <p className="owner-form-error">{error}</p>}
      <form className="verification-form" onSubmit={submit}>
        <label>Pharmacy registration number<input required maxLength={120} value={form.registrationNumber} onChange={(event) => setForm({ ...form, registrationNumber: event.target.value })} /></label>
        <label>Drug license number<input required maxLength={120} value={form.licenseNumber} onChange={(event) => setForm({ ...form, licenseNumber: event.target.value })} /></label>
        <label>License expiry date<input required type="date" value={form.licenseExpiryDate} onChange={(event) => setForm({ ...form, licenseExpiryDate: event.target.value })} /></label>
        <label>Authorized pharmacist name<input required maxLength={120} value={form.authorizedPharmacistName} onChange={(event) => setForm({ ...form, authorizedPharmacistName: event.target.value })} /></label>
        <label>Pharmacist registration number<input required maxLength={120} value={form.authorizedPharmacistRegistration} onChange={(event) => setForm({ ...form, authorizedPharmacistRegistration: event.target.value })} /></label>
        <label className="verification-evidence-upload">Evidence document (PDF, JPEG, PNG · up to 5 MB)<input required type="file" accept="application/pdf,image/jpeg,image/png" disabled={!evidenceUploadAvailable || saving} onChange={(event) => setEvidenceFile(event.target.files?.[0] ?? null)} />{evidenceFile && <small>{evidenceFile.name} · {(evidenceFile.size / 1024).toFixed(0)} KB</small>}</label>
        <button className="primary-cta dark" type="submit" disabled={!evidenceUploadAvailable || saving}>{saving ? 'Submitting securely…' : 'Submit for admin review'} <ArrowUpRight className="icon" /></button>
      </form>
    </section>
  )
}

type OwnerVerificationData = {
  pharmacy: {
    name: string
    approvalStatus: 'pending' | 'approved' | 'rejected' | 'revoked'
    rejectionReason: string | null
  }
  application: {
    licenseNumber: string | null
    licenseExpiryDate: string | null
    authorizedPharmacistName: string | null
    authorizedPharmacistRegistration: string | null
    submittedAt: string | null
  }
  review: {
    status: 'pending' | 'approved' | 'rejected' | 'revoked'
    reviewedAt: string | null
    rejectionReason: string | null
  } | null
  evidenceUploadAvailable: boolean
  evidenceUploadBlocker: string | null
}
function PharmacyApplicationStatusScreen({ token }: { token: string }) {
  const navigate = useNavigate()
  const [data, setData] = useState<OwnerVerificationData | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    let cancelled = false
    const loadStatus = async () => {
      setLoading(true)
      setLoadError('')
      try {
        const response = await ownerApiFetch('/api/owner/pharmacy/verification', token)
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || 'Could not load application status.')
        if (!cancelled) setData(result as OwnerVerificationData)
      } catch (reason) {
        if (!cancelled) setLoadError(reason instanceof Error ? reason.message : 'Could not load application status.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void loadStatus()
    return () => {
      cancelled = true
    }
  }, [token])

  const status = data?.pharmacy.approvalStatus
  const approved = status === 'approved'
  const submittedAt = data?.application.submittedAt
  const hasDecision = approved || status === 'rejected' || status === 'revoked'
  const notSubmitted = status === 'pending' && !submittedAt
  const statusTitle = approved
    ? 'Approved'
    : notSubmitted
      ? 'Verification not submitted'
      : status === 'rejected'
        ? 'Review needs attention'
        : status === 'revoked'
          ? 'Approval revoked'
          : 'Review pending'
  const statusDescription = approved
    ? 'An authorized administrator approved your pharmacy.'
    : notSubmitted
      ? 'Complete and submit your pharmacy verification before an administrator can begin the review.'
    : status === 'rejected'
      ? 'Your pharmacy is not visible to customers. Review the administrator’s note and complete any required follow-up.'
      : status === 'revoked'
        ? 'Your pharmacy is not visible to customers while its approval is revoked.'
        : 'Public listing remains unavailable until authorized approval.'
  const visibilityNote = status === 'pending'
    ? notSubmitted
      ? 'Your pharmacy remains hidden from customers until you submit the verification details and an administrator approves them.'
      : 'You may prepare your catalog, but customers cannot discover a pharmacy until it is approved.'
    : 'Your pharmacy remains hidden from the public catalog until an authorized administrator changes its status.'
  const formatDate = (value: string | null | undefined) => {
    if (!value) return null
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString()
  }
  const steps = [
    { title: 'Owner account created', description: 'Registration complete', state: 'complete' as const, Icon: CircleCheck },
    {
      title: 'Verification submitted',
      description: submittedAt ? `Submitted ${formatDate(submittedAt)}` : 'Complete licensing and pharmacist details, then submit required evidence.',
      state: submittedAt ? 'complete' as const : 'current' as const,
      Icon: ClipboardList,
    },
    {
      title: 'Super admin review',
      description: hasDecision
        ? `${statusTitle}${formatDate(data?.review?.reviewedAt) ? ` · reviewed ${formatDate(data?.review?.reviewedAt)}` : ''}`
        : submittedAt ? 'Awaiting an authorized administrator decision.' : 'Review starts after verification is submitted.',
      state: hasDecision ? 'complete' as const : submittedAt ? 'current' as const : 'waiting' as const,
      Icon: CalendarDays,
    },
    {
      title: 'Public listing enabled',
      description: approved ? 'Your pharmacy is approved for customer visibility.' : 'Only after authorized approval.',
      state: approved ? 'complete' as const : 'waiting' as const,
      Icon: CircleCheck,
    },
  ]

  return (
    <section className="o03-application-status">
      <header className="o03-heading">
        <button type="button" className="o03-back-button" onClick={() => navigate('/dashboard')} aria-label="Back to owner overview">
          <ArrowLeft aria-hidden="true" />
        </button>
        <div>
          <span>PHARMACY WORKSPACE</span>
          <h2>Application status</h2>
        </div>
      </header>

      {loading && <p className="o03-load-message" role="status">Loading current application status…</p>}
      {loadError && <p className="owner-form-error o03-error" role="alert">{loadError}</p>}

      {data && (
        <>
          <section className={`o03-review-banner ${status ?? 'pending'}`} aria-live="polite">
            <div>
              <small>PHARMACY APPROVAL</small>
              <h3>{statusTitle}</h3>
              <p>{statusDescription}</p>
            </div>
            <CalendarDays className="o03-banner-icon" aria-hidden="true" />
          </section>

          <section className="o03-timeline" aria-label="Application progress">
            {steps.map(({ title, description, state, Icon }) => (
              <div className={`o03-timeline-step ${state}`} key={title}>
                <span className="o03-step-marker"><Icon aria-hidden="true" /></span>
                <div>
                  <strong>{title}</strong>
                  <p>{description}</p>
                  {title === 'Super admin review' && data.review?.rejectionReason && (
                    <p className="o03-review-note">Administrator note: {data.review.rejectionReason}</p>
                  )}
                </div>
              </div>
            ))}
          </section>

          {!approved && (
            <p className="o03-visibility-note" role="status">
              <BadgeAlert aria-hidden="true" />
              {visibilityNote}
            </p>
          )}
        </>
      )}

      <div className="o03-actions">
        <button type="button" className="o03-primary-button" onClick={() => navigate('/dashboard/verification')}>
          {approved ? 'Review verification' : 'Complete verification'}
        </button>
        <button type="button" className="o03-secondary-button" onClick={() => navigate('/dashboard')}>
          Owner workspace
        </button>
      </div>
    </section>
  )
}

type OwnerDashboardData = {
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
  unsellableBatches?: Array<{
    medicineId: number
    medicineName: string
    batchId: number
    batchNumber: string
    expiryDate: string | null
    isExpired: boolean
    reason: 'expired' | 'blocked' | 'inactive'
    unsellableQuantity: number
  }>
}

const o17PreviewDate = (daysFromToday: number) => {
  const date = new Date()
  date.setDate(date.getDate() + daysFromToday)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

const o17PreviewDates = {
  upcoming: o17PreviewDate(18),
  expired: o17PreviewDate(-12),
  blocked: o17PreviewDate(120),
}

function PharmacyOverviewScreen({
  session,
  notificationCount,
  onOpenNotifications,
  onOpenInventory,
  onOpenOrders,
  onOpenFinance,
  onOpenAlerts,
  onOpenVerification,
  onOpenApplicationStatus,
}: {
  session: OwnerSession
  notificationCount: number
  onOpenNotifications: () => void
  onOpenInventory: (filter?: string) => void
  onOpenOrders: (filter?: string) => void
  onOpenFinance: () => void
  onOpenAlerts: () => void
  onOpenVerification: () => void
  onOpenApplicationStatus: () => void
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
  const alertCount = alerts
    ? alerts.lowStock.length + alerts.outOfStock.length + alerts.expiringBatches.length + (alerts.unsellableBatches?.length ?? 0)
    : null
  const approvalStatus = dashboard?.pharmacyApprovalStatus
  const approvalLabel = approvalStatus
    ? approvalStatus.charAt(0).toUpperCase() + approvalStatus.slice(1)
    : null
  const currency = formatOwnerCurrency
  const errorMessage = error || (!alerts && !loading ? 'Inventory alerts are unavailable right now.' : '')

  return (
    <section className="o01-owner-overview">
      <header className="o01-owner-hero">
        <div className="o01-owner-hero-top">
          <span>PHARMA PLUS / OWNER</span>
          <button
            type="button"
            aria-label={`View notifications${notificationCount ? `, ${notificationCount} unread` : ''}`}
            onClick={onOpenNotifications}
          >
            <BellRing className="icon" aria-hidden="true" />
            {notificationCount > 0 && <span className="o01-owner-notification-count">{notificationCount > 9 ? '9+' : notificationCount}</span>}
          </button>
        </div>
        <h1>{session.user.pharmacyName}</h1>
        <p>Business overview · {session.user.fullName}</p>
        {approvalLabel && <span className={`o01-approval-badge ${approvalStatus}`}>{approvalLabel}</span>}
      </header>

      <div className="o01-overview-content">
        {approvalStatus && approvalStatus !== 'approved' && (
          <section className={`o01-approval-notice ${approvalStatus === 'rejected' || approvalStatus === 'revoked' ? 'rejected' : ''}`} role="status">
            <div>
              <strong>
                {approvalStatus === 'pending'
                  ? 'Your pharmacy application is under review'
                  : approvalStatus === 'rejected'
                    ? 'Your pharmacy application needs attention'
                    : 'Pharmacy approval is not active'}
              </strong>
              <p>
                {approvalStatus === 'pending'
                  ? 'Your pharmacy is not visible in the public catalog until an authorized administrator approves it.'
                  : 'Review your verification details and application status for the next steps.'}
              </p>
            </div>
            <button type="button" onClick={approvalStatus === 'pending' ? onOpenApplicationStatus : onOpenVerification}>
              {approvalStatus === 'pending' ? 'View status' : 'Review'}
            </button>
          </section>
        )}

        {errorMessage && <p className="o01-overview-error owner-form-error" role="alert">{errorMessage}</p>}

        <div className="o01-kpi-grid" aria-label="Pharmacy performance summary">
          <button type="button" className="o01-kpi-card" onClick={onOpenFinance}>
            <span>Today’s sales</span>
            <strong>{loading || !kpis ? '—' : currency(kpis.todayGrossSales)}</strong>
            <small>Gross order value</small>
          </button>
          <button type="button" className="o01-kpi-card" onClick={() => onOpenOrders()}>
            <span>Online orders</span>
            <strong>{loading || !kpis ? '—' : kpis.todayOnlineOrders.toLocaleString('en-IN')}</strong>
            <small>{loading || !kpis ? '—' : `${kpis.pendingOnlineOrders} awaiting action`}</small>
          </button>
          <button type="button" className="o01-kpi-card" onClick={() => onOpenInventory()}>
            <span>Active listings</span>
            <strong>{loading || !kpis ? '—' : kpis.activeMedicines.toLocaleString('en-IN')}</strong>
            <small>Catalog overview</small>
          </button>
          <button type="button" className="o01-kpi-card" onClick={onOpenAlerts}>
            <span>Stock alerts</span>
            <strong>{loading || alertCount === null ? '—' : alertCount.toLocaleString('en-IN')}</strong>
            <small>Low stock and expiry</small>
          </button>
        </div>

        <section className="o01-sales-card">
          <div className="o01-section-heading">
            <h2>Sales overview</h2>
            <button type="button" onClick={onOpenFinance}>Reports <ArrowUpRight className="icon" aria-hidden="true" /></button>
          </div>
          <div className="o01-chart-heading">
            <label className="sr-only" htmlFor="o01-sales-range">Sales chart range</label>
            <select id="o01-sales-range" value={range} onChange={(event) => setRange(event.target.value as typeof range)}>
              <option value="today">Today</option>
              <option value="week">This week</option>
              <option value="month">This month</option>
            </select>
            <span>Online + POS</span>
          </div>
          {loading ? <p className="inventory-note">Loading sales overview…</p> : dashboard ? (
            <div className="o01-chart" role="img" aria-label={`${range} sales chart showing actual gross sales and collected payments`}>
              <Suspense fallback={<p className="inventory-note">Loading chart…</p>}>
                <OwnerSalesChart data={dashboard.sales} range={range} />
              </Suspense>
            </div>
          ) : <p className="inventory-note">Sales are unavailable until the dashboard data loads.</p>}
          <div className="o01-chart-legend">
            <span><i className="gross-bar" /> Gross sales</span>
            <span><i className="collected-bar" /> Collected</span>
          </div>
        </section>

        <section className="o01-attention-section">
          <h2>Needs your attention</h2>
          <div className="o01-attention-card">
            <button type="button" className="o01-attention-row" onClick={() => onOpenOrders('status=pending')}>
              <span className="o01-attention-icon orders"><ShoppingBag className="icon" aria-hidden="true" /></span>
              <span className="o01-attention-copy">
                <strong>{loading || !kpis ? 'Pending online orders' : `${kpis.pendingOnlineOrders} pending online orders`}</strong>
                <small>Review orders that need your action</small>
              </span>
              <span className="o01-action-pill">Action</span>
            </button>
            <button type="button" className="o01-attention-row" onClick={onOpenAlerts}>
              <span className="o01-attention-icon alerts"><BadgeAlert className="icon" aria-hidden="true" /></span>
              <span className="o01-attention-copy">
                <strong>{loading || alertCount === null ? 'Inventory alerts' : `${alertCount} inventory alerts`}</strong>
                <small>Low stock, blocked stock, and expiry</small>
              </span>
              <ChevronRight className="o01-attention-arrow" aria-hidden="true" />
            </button>
          </div>
        </section>
      </div>
    </section>
  )
}

function PharmacyAlertsScreen({
  token,
  previewMode,
  previewState: initialPreviewState,
  onOpenInventory,
}: {
  token: string
  previewMode: boolean
  previewState: 'populated' | 'empty' | 'loading' | 'error'
  onOpenInventory: (filter?: string) => void
}) {
  const navigate = useNavigate()
  const [activeTab, setActiveTab] = useState<'low-stock' | 'expiring' | 'unsellable'>('low-stock')
  const [previewState, setPreviewState] = useState(initialPreviewState)
  const [alerts, setAlerts] = useState<OwnerDashboardAlerts | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const demoAlerts = useMemo<OwnerDashboardAlerts>(() => {
    return {
      lowStock: [
        { medicineId: 910001, name: 'ORS Powder', reorderLevel: 20, sellableStock: 8 },
        { medicineId: 910002, name: 'Paracetamol 500 mg', reorderLevel: 30, sellableStock: 12 },
      ],
      outOfStock: [],
      expiringBatches: [{
        medicineId: 910001,
        medicineName: 'ORS Powder',
        batchId: 920001,
        batchNumber: 'DEMO-ORS-024',
        expiryDate: o17PreviewDates.upcoming,
        daysUntilExpiry: 18,
        sellableQuantity: 12,
        purchasePrice: 12,
        purchaseCostAtRisk: 144,
      }],
      unsellableBatches: [
        {
          medicineId: 910003,
          medicineName: 'Cetirizine 10 mg',
          batchId: 920002,
          batchNumber: 'DEMO-CET-EXPIRED',
          expiryDate: o17PreviewDates.expired,
          isExpired: true,
          reason: 'expired',
          unsellableQuantity: 6,
        },
        {
          medicineId: 910004,
          medicineName: 'Sterile Gauze',
          batchId: 920003,
          batchNumber: 'DEMO-GAUZE-QA',
          expiryDate: o17PreviewDates.blocked,
          isExpired: false,
          reason: 'blocked',
          unsellableQuantity: 3,
        },
      ],
    }
  }, [])
  const emptyAlerts = useMemo<OwnerDashboardAlerts>(() => ({
    lowStock: [],
    outOfStock: [],
    expiringBatches: [],
    unsellableBatches: [],
  }), [])

  useEffect(() => {
    if (previewMode) return
    let cancelled = false
    const loadAlerts = async () => {
      setLoading(true)
      setError('')
      try {
        const response = await ownerApiFetch('/api/owner/alerts', token)
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || 'Could not load inventory alerts.')
        if (!cancelled) setAlerts(result as OwnerDashboardAlerts)
      } catch (requestError) {
        if (!cancelled) setError(requestError instanceof Error ? requestError.message : 'Could not load inventory alerts.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void loadAlerts()
    return () => {
      cancelled = true
    }
  }, [previewMode, refreshKey, token])

  const effectivePreviewState = previewMode ? previewState : null
  const displayAlerts = previewMode
    ? effectivePreviewState === 'empty'
      ? emptyAlerts
      : effectivePreviewState === 'populated'
        ? demoAlerts
        : null
    : alerts
  const displayLoading = previewMode ? effectivePreviewState === 'loading' : loading
  const displayError = previewMode
    ? effectivePreviewState === 'error'
      ? 'Preview error state: sample alert data could not be loaded.'
      : ''
    : error
  const stockItems = displayAlerts ? [
    ...displayAlerts.outOfStock.map((item) => ({ ...item, severity: 'out-of-stock' as const })),
    ...displayAlerts.lowStock.map((item) => ({ ...item, severity: 'low-stock' as const })),
  ] : []
  const expiringBatches = displayAlerts?.expiringBatches.filter((batch) => batch.daysUntilExpiry >= 0) ?? []
  const unsellableBatches = displayAlerts?.unsellableBatches ?? []
  const totalAlerts = stockItems.length + expiringBatches.length + unsellableBatches.length
  const tabCounts = {
    'low-stock': stockItems.length,
    expiring: expiringBatches.length,
    unsellable: unsellableBatches.length,
  }
  const openBatch = (medicineId: number) => navigate(`/dashboard/medicines?view=batches&medicineId=${medicineId}`)

  return (
    <section className="o17-alerts-screen">
      <div className="pharmacy-page-heading">
        <div><h3>Stock alerts</h3><p>Low stock, upcoming expiry and inventory that cannot be sold.</p></div>
        <div className="o17-heading-actions">
          {!previewMode && (
            <button type="button" className="o17-refresh-button" onClick={() => setRefreshKey((key) => key + 1)} disabled={displayLoading}>
              <RefreshCw className="icon" aria-hidden="true" /> Refresh
            </button>
          )}
          <button type="button" className="text-action" onClick={() => onOpenInventory()}>Open inventory</button>
        </div>
      </div>
      {previewMode && (
        <div className="o17-preview-notice">
          <span><strong>Development preview</strong> · sample data only · no database writes</span>
          <label>
            <span>Preview state</span>
            <select value={effectivePreviewState ?? 'populated'} onChange={(event) => setPreviewState(event.target.value as typeof previewState)}>
              <option value="populated">Populated</option>
              <option value="empty">Empty</option>
              <option value="loading">Loading</option>
              <option value="error">Error</option>
            </select>
          </label>
        </div>
      )}
      {displayError && <p className="owner-form-error" role="alert">{displayError}{!previewMode && (
        <button type="button" className="o17-retry-button" onClick={() => setRefreshKey((key) => key + 1)}>Try again</button>
      )}</p>}
      {displayLoading ? <p className="inventory-note o17-loading" role="status"><span className="o17-spinner" /> Loading pharmacy alerts…</p> : displayAlerts && (
        <>
          {totalAlerts > 0 && (
            <div className="o17-summary-notice">
              <span className="o17-summary-icon"><BadgeAlert className="icon" aria-hidden="true" /></span>
              <span><strong>{totalAlerts} items need review</strong><small>Check stock levels, expiry dates and unsellable batches.</small></span>
              <button type="button" onClick={() => navigate('/dashboard/purchases')}>Purchase orders <ChevronRight className="icon" aria-hidden="true" /></button>
            </div>
          )}
          {totalAlerts === 0 && (
            <div className="o17-all-clear">
              <span className="o17-all-clear-icon"><Check className="icon" aria-hidden="true" /></span>
              <strong>Everything looks good</strong>
              <p>No low-stock, expiring or unsellable inventory needs attention right now.</p>
            </div>
          )}
          <div className="o17-tabs" role="tablist" aria-label="Inventory alert types">
            <button type="button" role="tab" aria-selected={activeTab === 'low-stock'} className={activeTab === 'low-stock' ? 'active' : ''} onClick={() => setActiveTab('low-stock')}>
              Low stock <span>{tabCounts['low-stock']}</span>
            </button>
            <button type="button" role="tab" aria-selected={activeTab === 'expiring'} className={activeTab === 'expiring' ? 'active' : ''} onClick={() => setActiveTab('expiring')}>
              Expiring <span>{tabCounts.expiring}</span>
            </button>
            <button type="button" role="tab" aria-selected={activeTab === 'unsellable'} className={activeTab === 'unsellable' ? 'active' : ''} onClick={() => setActiveTab('unsellable')}>
              Unsellable <span>{tabCounts.unsellable}</span>
            </button>
          </div>
          {activeTab === 'low-stock' && (
            <section className="o17-alert-group" role="tabpanel">
              <div className="o17-group-heading"><div><span>REPLENISHMENT</span><h4>Stock level alerts</h4></div><small>{stockItems.length} items</small></div>
              {stockItems.length ? stockItems.map((item) => (
              <button
                type="button"
                className="o17-alert-row"
                key={`${item.medicineId}-${item.severity}`}
                onClick={() => onOpenInventory(item.severity === 'out-of-stock' ? 'filter=out-of-stock' : 'filter=low-stock')}
              >
                <span className={item.severity === 'out-of-stock' ? 'o17-alert-icon critical' : 'o17-alert-icon'}><Package className="icon" /></span>
                <span><strong>{item.name}</strong><small>{item.severity === 'out-of-stock' ? 'Out of sellable stock' : `Reorder when stock reaches ${item.reorderLevel}`}</small></span>
                <b className={item.severity === 'out-of-stock' ? 'critical' : ''}>{item.sellableStock} left</b>
                <ChevronRight className="o17-row-arrow" aria-hidden="true" />
              </button>
              )) : <div className="o17-alert-empty"><strong>No low-stock alerts</strong><span>All active medicines meet their reorder levels.</span></div>}
            </section>
          )}
          {activeTab === 'expiring' && (
            <section className="o17-alert-group" role="tabpanel">
              <div className="o17-group-heading"><div><span>EXPIRY WATCH</span><h4>Upcoming expiry</h4></div><small>Next 90 days</small></div>
              {expiringBatches.length ? expiringBatches.slice(0, 12).map((batch) => (
                <button type="button" className="o17-alert-row" key={batch.batchId} onClick={() => openBatch(batch.medicineId)}>
                  <span className="o17-alert-icon expiry"><CalendarDays className="icon" aria-hidden="true" /></span>
                  <span><strong>{batch.medicineName}</strong><small>Batch {batch.batchNumber} · expires {new Date(`${batch.expiryDate}T00:00:00`).toLocaleDateString('en-IN')}</small></span>
                  <b>{batch.sellableQuantity} sale units</b>
                  <ChevronRight className="o17-row-arrow" aria-hidden="true" />
                </button>
              )) : <div className="o17-alert-empty"><strong>No upcoming expiry</strong><span>No sellable batches expire within 90 days.</span></div>}
              {expiringBatches.length > 12 && <button type="button" className="text-action" onClick={() => onOpenInventory('filter=expiring&days=90')}>View all expiring batches</button>}
            </section>
          )}
          {activeTab === 'unsellable' && (
            <section className="o17-alert-group" role="tabpanel">
              <div className="o17-group-heading"><div><span>REVIEW REQUIRED</span><h4>Unsellable stock</h4></div><small>{unsellableBatches.length} batches</small></div>
              {unsellableBatches.length ? unsellableBatches.map((batch) => (
                <button type="button" className="o17-alert-row" key={batch.batchId} onClick={() => openBatch(batch.medicineId)}>
                  <span className="o17-alert-icon critical"><Package className="icon" aria-hidden="true" /></span>
                  <span><strong>{batch.medicineName}</strong><small>
                    {batch.reason === 'expired' ? 'Expired' : batch.reason === 'inactive' ? 'Medicine listing inactive' : 'Blocked for sale'}
                    {batch.expiryDate ? ` · Batch ${batch.batchNumber} · ${new Date(`${batch.expiryDate}T00:00:00`).toLocaleDateString('en-IN')}` : ` · Batch ${batch.batchNumber}`}
                  </small></span>
                  <b className="critical">{batch.unsellableQuantity} sale units</b>
                  <ChevronRight className="o17-row-arrow" aria-hidden="true" />
                </button>
              )) : <div className="o17-alert-empty"><strong>No unsellable stock</strong><span>No expired, blocked or inactive-product stock needs review.</span></div>}
            </section>
          )}
        </>
      )}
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
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [inventory, setInventory] = useState<InventoryRecord[]>([])
  const [sales, setSales] = useState<PosSaleSummary[]>([])
  const [prescriptions, setPrescriptions] = useState<PosPrescription[]>([])
  const [prescriptionAccessDenied, setPrescriptionAccessDenied] = useState(false)
  const [cart, setCart] = useState<Array<{ medicine: InventoryRecord; quantity: number; prescriptionId: string }>>([])
  const [search, setSearch] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'upi' | 'other'>('cash')
  const [paymentReference, setPaymentReference] = useState('')
  const [invoice, setInvoice] = useState<PosInvoice | null>(null)
  const [currentSale, setCurrentSale] = useState<PosSaleSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const idempotencyKey = useRef<string | null>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const requestedStep = searchParams.get('step')
  const posStep = requestedStep === 'payment' && cart.length > 0
    ? 'payment'
    : requestedStep === 'complete' && invoice ? 'complete' : 'sale'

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
    if ((requestedStep === 'payment' && cart.length === 0) || (requestedStep === 'complete' && !invoice)) {
      setSearchParams({}, { replace: true })
    }
  }, [cart.length, invoice, requestedStep, setSearchParams])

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
    setInvoice(null)
    setCurrentSale(null)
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

  const eligiblePrescriptionsFor = (line: typeof cart[number]) => prescriptions.filter((prescription) =>
    prescription.items.some((item) =>
      item.medicineId === line.medicine.id && item.remainingQuantity >= line.quantity))

  const hasValidPrescription = (line: typeof cart[number]) =>
    !line.medicine.prescriptionRequired ||
    (/^[1-9]\d*$/.test(line.prescriptionId) &&
      eligiblePrescriptionsFor(line).some((prescription) => prescription.id === Number(line.prescriptionId)))

  const continueToPayment = () => {
    if (!cart.length) {
      setError('Add at least one medicine before proceeding to payment.')
      return
    }
    if (cart.some((line) => {
      const available = line.medicine.availableQuantity ?? line.medicine.availableStock ?? line.medicine.stock
      return !line.medicine.available || line.quantity > available
    })) {
      setError('Refresh stock and review quantities before proceeding.')
      return
    }
    if (cart.some((line) => !hasValidPrescription(line))) {
      setError('Select a current approved prescription with enough remaining quantity for every prescription-only medicine.')
      return
    }
    setError('')
    setSearchParams({ step: 'payment' })
  }

  const recordSale = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!cart.length) {
      setError('Scan or add at least one medicine before completing the sale.')
      return
    }
    if (cart.some((line) => !hasValidPrescription(line))) {
      setError('Select a current approved prescription with enough remaining quantity for every prescription-only medicine.')
      return
    }
    if (paymentMethod === 'cash' && paymentReference.trim()) {
      setError('A payment reference can only be recorded for UPI or other non-cash payments.')
      return
    }
    setSaving(true)
    setError('')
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
      setCurrentSale({
        id: result.id,
        orderNumber: result.orderNumber,
        total: result.total,
        paymentMethod: result.paymentMethod,
        paymentStatus: result.paymentStatus,
        createdAt: result.createdAt,
        invoiceNumber: result.invoice.invoiceNumber,
      } as PosSaleSummary)
      setCart([])
      setPaymentReference('')
      idempotencyKey.current = null
      setSearchParams({ step: 'complete' })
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
      setCurrentSale(sale)
      setSearchParams({ step: 'complete' })
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load the saved invoice.')
    }
  }

  const startNewSale = () => {
    setCart([])
    setSearch('')
    setPaymentMethod('cash')
    setPaymentReference('')
    setInvoice(null)
    setCurrentSale(null)
    setError('')
    setSearchParams({}, { replace: true })
  }

  const findBarcodeMatch = () => {
    const scannedCode = search.trim().toLocaleLowerCase()
    const barcodeMatches = inventory.filter((medicine) => (
      medicine.sku?.trim().toLocaleLowerCase() === scannedCode
      || medicine.barcode?.trim().toLocaleLowerCase() === scannedCode
    ))
    if (barcodeMatches.length === 1) {
      addMedicine(barcodeMatches[0])
      setSearch('')
    } else if (barcodeMatches.length > 1) {
      setError('This code matches multiple medicines. Search and select the correct product.')
    } else {
      setError('No exact SKU or barcode match. Search and select a medicine.')
    }
  }

  return (
    <section className={`pos-screen o12-pos-screen o12-pos-${posStep}`}>
      {error && <p className="owner-form-error" role="alert">{error}</p>}

      {posStep === 'sale' && <>
        <header className="o12-pos-heading">
          <div>
            <p className="eyebrow">PHARMACY WORKSPACE</p>
            <h3>Point of sale</h3>
            <p>Walk-in sale · quantity is counted by listed pack/container, not by individual contents.</p>
          </div>
          <button type="button" className="quiet-action" onClick={() => void loadPosData()} disabled={loading}>
            {loading ? 'Refreshing…' : 'Refresh stock'}
          </button>
        </header>

        <section className="o12-pos-catalog">
          <label className="pos-search">
            <Search className="icon" />
            <input
              ref={searchInputRef}
              type="search"
              autoComplete="off"
              placeholder="Search or scan SKU / barcode"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return
                event.preventDefault()
                findBarcodeMatch()
              }}
            />
          </label>
          <button type="button" className="o12-scan-button" onClick={() => searchInputRef.current?.focus()}>
            Scan barcode
          </button>
          <p className="o12-scan-help">Use a barcode scanner that types into this field, or enter the exact medicine SKU or barcode.</p>
          <div className="o12-product-list">
            {loading ? <p className="empty-state-card compact-empty">Loading sellable inventory…</p> :
              matchingMedicines.map((medicine) => {
                const available = medicine.availableQuantity ?? medicine.availableStock ?? medicine.stock
                return (
                  <button
                    type="button"
                    className="o12-product"
                    key={medicine.id}
                    disabled={!medicine.available || available < 1}
                    onClick={() => addMedicine(medicine)}
                  >
                    {medicine.imageUrl
                      ? <img src={medicine.imageUrl} alt="" className="o12-product-image" />
                      : <span className="o12-product-placeholder" aria-hidden="true">{medicine.name.slice(0, 1)}</span>}
                    <span className="o12-product-details">
                      <strong>{medicine.name}</strong>
                      <small>{medicine.pack || 'Per sale unit'} · {available} sellable sale units</small>
                      {medicine.prescriptionRequired && <small className="o12-rx-badge">Prescription required</small>}
                    </span>
                    <strong className="o12-product-price">{formatOwnerCurrency(medicine.price)}</strong>
                  </button>
                )
              })}
            {!loading && matchingMedicines.length === 0 && <p className="empty-state-card compact-empty">No medicines match this search.</p>}
          </div>
        </section>

        <section className="o12-pos-cart-card">
          <header><h4>Current sale</h4><span>{cart.reduce((sum, line) => sum + line.quantity, 0)} sale units</span></header>
          {cart.length ? <div className="o12-cart-list">
            {cart.map((line) => {
              const available = line.medicine.availableQuantity ?? line.medicine.availableStock ?? line.medicine.stock
              return (
                <article className="o12-cart-item" key={line.medicine.id}>
                  <div className="o12-cart-product">
                    {line.medicine.imageUrl
                      ? <img src={line.medicine.imageUrl} alt="" className="o12-product-image" />
                      : <span className="o12-product-placeholder" aria-hidden="true">{line.medicine.name.slice(0, 1)}</span>}
                    <span><strong>{line.medicine.name}</strong><small>{line.medicine.pack || 'Per sale unit'} · {formatOwnerCurrency(line.medicine.price)}</small></span>
                  </div>
                  <div className="o12-quantity-control" aria-label={`Quantity of ${line.medicine.name}`}>
                    <button
                      type="button"
                      aria-label={`Remove one ${line.medicine.name}`}
                      disabled={line.quantity <= 1}
                      onClick={() => setCart((current) => current.map((item) => item.medicine.id === line.medicine.id
                        ? { ...item, quantity: item.quantity - 1 }
                        : item))}
                    >−</button>
                    <strong>{line.quantity}</strong>
                    <button
                      type="button"
                      aria-label={`Add one ${line.medicine.name}`}
                      disabled={line.quantity >= available}
                      onClick={() => setCart((current) => current.map((item) => item.medicine.id === line.medicine.id
                        ? { ...item, quantity: item.quantity + 1 }
                        : item))}
                    >+</button>
                  </div>
                  <strong className="o12-line-total">{formatOwnerCurrency(Math.round(line.medicine.price * 100) * line.quantity / 100)}</strong>
                  {line.medicine.prescriptionRequired && (
                    <label className="pos-prescription">
                      Approved prescription
                      <select
                        required
                        value={line.prescriptionId}
                        onChange={(event) => setCart((current) => current.map((item) => item.medicine.id === line.medicine.id
                          ? { ...item, prescriptionId: event.target.value }
                          : item))}
                      >
                        <option value="">Select current prescription</option>
                        {eligiblePrescriptionsFor(line).map((prescription) => (
                            <option key={prescription.id} value={prescription.id}>
                              #{prescription.id} · {prescription.customerName} · valid to {prescription.validUntil}
                            </option>
                          ))}
                      </select>
                      {prescriptionAccessDenied && <small>Only an authorized pharmacist can view or dispense against prescriptions.</small>}
                      {!prescriptionAccessDenied && eligiblePrescriptionsFor(line).length === 0 && <small>No approved prescription has enough available quantity for this item.</small>}
                    </label>
                  )}
                  <button type="button" className="pos-remove" onClick={() => setCart((current) => current.filter((item) => item.medicine.id !== line.medicine.id))}>Remove</button>
                </article>
              )
            })}
          </div> : <p className="pos-empty-cart">Search or scan a medicine to add it to this sale.</p>}
        </section>

        <section className="o12-pos-summary">
          <p><span>Subtotal</span><strong>{formatOwnerCurrency(invoiceTotals.subtotalCents / 100)}</strong></p>
          <p><span>Discount</span><strong>{formatOwnerCurrency(0)}</strong></p>
          <p><span>GST</span><strong>{formatOwnerCurrency(invoiceTotals.taxCents / 100)}</strong></p>
          <p className="o12-pos-total"><span>Total</span><strong>{formatOwnerCurrency((invoiceTotals.subtotalCents + invoiceTotals.taxCents) / 100)}</strong></p>
          <small>No discount is applied to POS sales.</small>
        </section>
        <p className="o12-stock-note">POS uses the same sellable stock and restricted-dispensing checks as online orders.</p>
        <button type="button" className="primary-cta dark o12-proceed-button" disabled={loading || cart.length === 0} onClick={continueToPayment}>
          Proceed to payment
        </button>

        <section className="pos-recent-sales">
          <h4>Recent counter sales</h4>
          {sales.length ? sales.slice(0, 8).map((sale) => (
            <button type="button" key={sale.id} onClick={() => void showSavedInvoice(sale)}>
              <span><strong>{sale.orderNumber}</strong><small>{new Date(sale.createdAt).toLocaleString()} · {sale.paymentMethod} · {sale.paymentStatus}</small></span>
              <span>{formatOwnerCurrency(sale.total)}<small>{sale.invoiceNumber || 'Invoice unavailable'}</small></span>
            </button>
          )) : <p className="pos-empty-cart">Completed POS sales will appear here.</p>}
        </section>
      </>}

      {posStep === 'payment' && <>
        <header className="o13-pos-heading">
          <button type="button" className="o13-back-button" onClick={() => setSearchParams({})} aria-label="Back to point of sale">‹</button>
          <div><p className="eyebrow">PHARMACY WORKSPACE</p><h3>POS payment &amp; invoice</h3></div>
        </header>
        <form className="o13-payment-form" onSubmit={(event) => void recordSale(event)}>
          <section className="o13-sale-total">
            <p>POS / CURRENT SALE</p>
            <strong>{formatOwnerCurrency((invoiceTotals.subtotalCents + invoiceTotals.taxCents) / 100)}</strong>
            <small>{cart.reduce((sum, line) => sum + line.quantity, 0)} sale units · Walk-in customer</small>
          </section>
          <fieldset className="o13-payment-options" disabled={saving}>
            <legend>Record payment state</legend>
            <label className={paymentMethod === 'cash' ? 'o13-payment-option selected' : 'o13-payment-option'}>
              <input type="radio" name="payment-method" value="cash" checked={paymentMethod === 'cash'} onChange={() => {
                setPaymentMethod('cash')
                setPaymentReference('')
              }} />
              <span><strong>Cash</strong><small>Record payment received at the counter</small></span>
              <span className="o13-radio-indicator" aria-hidden="true" />
            </label>
            <label className={paymentMethod === 'upi' ? 'o13-payment-option selected' : 'o13-payment-option'}>
              <input type="radio" name="payment-method" value="upi" checked={paymentMethod === 'upi'} onChange={() => setPaymentMethod('upi')} />
              <span><strong>UPI</strong><small>Record as pending; no gateway verification</small></span>
              <span className="o13-radio-indicator" aria-hidden="true" />
            </label>
            <label className={paymentMethod === 'other' ? 'o13-payment-option selected' : 'o13-payment-option'}>
              <input type="radio" name="payment-method" value="other" checked={paymentMethod === 'other'} onChange={() => setPaymentMethod('other')} />
              <span><strong>Other / pending</strong><small>Record the actual payment status as pending</small></span>
              <span className="o13-radio-indicator" aria-hidden="true" />
            </label>
          </fieldset>
          {paymentMethod !== 'cash' && <label className="pos-field">Payment reference (optional; does not confirm payment)
            <input maxLength={120} value={paymentReference} disabled={saving} onChange={(event) => setPaymentReference(event.target.value)} />
          </label>}
          <section className="o13-invoice-lines">
            <h4>Invoice items</h4>
            {cart.map((line) => (
              <article key={line.medicine.id}>
                <span><strong>{line.medicine.name}</strong><small>{line.quantity} × {line.medicine.pack || 'sale unit'}</small></span>
                <strong>{formatOwnerCurrency((Math.round(line.medicine.price * 100) * line.quantity) / 100)}</strong>
              </article>
            ))}
            <div className="o13-invoice-total"><span>Subtotal + GST</span><strong>{formatOwnerCurrency((invoiceTotals.subtotalCents + invoiceTotals.taxCents) / 100)}</strong></div>
          </section>
          <p className="o13-payment-note">Payment state is recorded by the pharmacy. No external gateway settlement is implied.</p>
          <button type="submit" className="primary-cta dark o13-complete-button" disabled={saving || loading || cart.length === 0}>
            {saving ? 'Recording sale…' : 'Complete sale and create invoice'}
          </button>
        </form>
      </>}

      {posStep === 'complete' && invoice && <>
        <header className="o13-pos-heading">
          <button type="button" className="o13-back-button" onClick={startNewSale} aria-label="Start a new sale">‹</button>
          <div><p className="eyebrow">SALE COMPLETED</p><h3>Invoice ready</h3></div>
        </header>
        <p className="verification-success" role="status">
          Sale {currentSale?.orderNumber} completed. Payment: {currentSale?.paymentStatus ?? 'recorded as shown'}.
        </p>
        <section className="pos-invoice-print">
          <div className="pos-invoice-header">
            <div><h2>{invoice.pharmacy.legalName || invoice.pharmacy.name}</h2>{invoice.pharmacy.legalName && <p>Trading as {invoice.pharmacy.name}</p>}<p>{[invoice.pharmacy.address, invoice.pharmacy.city, invoice.pharmacy.state, invoice.pharmacy.postalCode].filter(Boolean).join(', ')}</p><p>{invoice.pharmacy.phone || ''} {invoice.pharmacy.gstin ? `· GSTIN ${invoice.pharmacy.gstin}` : ''}</p></div>
            <div><strong>INVOICE</strong><span>{invoice.invoiceNumber}</span><small>{new Date(invoice.issuedAt).toLocaleString()}</small></div>
          </div>
          <table>
            <thead><tr><th>Medicine</th><th>HSN</th><th>Qty</th><th>Rate</th><th>Taxable</th><th>GST</th><th>Total</th></tr></thead>
            <tbody>{invoice.items.map((item) => <tr key={item.medicineId}>
              <td>{item.name}</td><td>{item.hsnCode || '—'}</td>
              <td>{item.quantity} {item.quantityUnit}{item.baseUnitQuantity ? ` (${item.baseUnitQuantity} ${item.packUnit})` : ''}</td>
              <td>{formatOwnerCurrency(item.unitPrice)}</td><td>{formatOwnerCurrency(item.taxableAmount)}</td>
              <td>{item.gstRate}% · {formatOwnerCurrency(item.taxAmount)}</td><td>{formatOwnerCurrency(item.lineTotal)}</td>
            </tr>)}</tbody>
          </table>
          <div className="pos-invoice-totals"><p>Subtotal <strong>{formatOwnerCurrency(invoice.subtotal)}</strong></p><p>GST <strong>{formatOwnerCurrency(invoice.taxAmount)}</strong></p><p>Total <strong>{formatOwnerCurrency(invoice.total)}</strong></p></div>
          <p className="pos-invoice-note">Walk-in sale · Payment status: {currentSale?.paymentStatus ?? 'not available'} · No external gateway settlement is implied.</p>
          <button type="button" className="quiet-action" onClick={() => window.print()}>Print invoice</button>
        </section>
        <div className="o13-complete-actions">
          <button type="button" className="quiet-action" onClick={() => navigate('/dashboard/finance')}>View invoices</button>
          <button type="button" className="primary-cta dark" onClick={startNewSale}>Start next sale</button>
        </div>
      </>}
    </section>
  )
}
function PharmacyOrdersScreen({ token, orderId, orderView }: { token: string; orderId?: string; orderView?: string }) {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const orderReadRevision = useRef(0)
  const [orders, setOrders] = useState<CustomerOrder[]>([])
  const [otpInputs, setOtpInputs] = useState<Record<number, string>>({})
  const [transitionNotes, setTransitionNotes] = useState<Record<number, string>>({})
  const [loading, setLoading] = useState(true)
  const [hasLoadedOrders, setHasLoadedOrders] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [savingId, setSavingId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [deliveryVerificationFeedback, setDeliveryVerificationFeedback] = useState<{
    orderId: number
    message: string
    attemptsRemaining?: number
    lockedUntil?: string
  } | null>(null)
  const queueFilter = ownerOrderQueueForStatus(searchParams.get('status'))

  useEffect(() => {
    const lockedUntil = deliveryVerificationFeedback?.lockedUntil
    if (!lockedUntil) return
    const delay = Date.parse(lockedUntil) - Date.now()
    const timeout = window.setTimeout(
      () => setDeliveryVerificationFeedback(null),
      Number.isFinite(delay) ? Math.max(delay, 0) : 0,
    )
    return () => window.clearTimeout(timeout)
  }, [deliveryVerificationFeedback?.lockedUntil])

  const loadOrders = useCallback(async () => {
    const requestRevision = orderReadRevision.current
    try {
      const response = await ownerApiFetch('/api/owner/orders', token)
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not load pharmacy orders.')
      if (!Array.isArray(result)) throw new Error('The pharmacy order response was not valid.')
      if (requestRevision !== orderReadRevision.current) return true
      setOrders(result as CustomerOrder[])
      setHasLoadedOrders(true)
      setError('')
      return true
    } catch (requestError) {
      if (requestRevision !== orderReadRevision.current) return true
      const message = requestError instanceof Error ? requestError.message : 'Could not refresh pharmacy orders.'
      setError(`${message} Any previously loaded orders are kept; retrying automatically.`)
      return false
    } finally {
      setLoading(false)
    }
  }, [token])

  useRetryingPolling(loadOrders, savingId === null)

  const refreshOrders = async () => {
    setRefreshing(true)
    try {
      await loadOrders()
    } finally {
      setRefreshing(false)
    }
  }

  const updateStatus = async (order: CustomerOrder, status: string, noteOverride?: string) => {
    if (savingId === order.id) return
    orderReadRevision.current += 1
    setSavingId(order.id)
    setError('')
    try {
      const declining = status === 'declined'
      const verifyingDelivery = status === 'delivered'
      if (verifyingDelivery) setDeliveryVerificationFeedback(null)
      const response = await ownerApiFetch(
        `/api/owner/orders/${order.id}/${declining ? 'decline' : verifyingDelivery ? 'verify-delivery' : 'transition'}`,
        token,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(declining ? {
            reason: noteOverride ?? transitionNotes[order.id] ?? '',
          } : verifyingDelivery ? {
            code: (otpInputs[order.id] ?? '').replace(/\D/g, ''),
          } : {
            status,
            expectedStatus: order.status,
            note: noteOverride ?? transitionNotes[order.id] ?? '',
          }),
        },
      )
      const result = await response.json()
      if (!response.ok) {
        const message = result.error || 'Could not update order status.'
        if (verifyingDelivery) {
          if (response.status === 409 && result.currentStatus === 'delivered') {
            setOtpInputs((current) => ({ ...current, [order.id]: '' }))
            await loadOrders()
            navigate(`/dashboard/orders/${order.id}/delivered`)
            return
          }
          setDeliveryVerificationFeedback({
            orderId: order.id,
            message,
            ...(Number.isInteger(result.attemptsRemaining) ? { attemptsRemaining: result.attemptsRemaining } : {}),
            ...(typeof result.lockedUntil === 'string' ? { lockedUntil: result.lockedUntil } : {}),
          })
          setOtpInputs((current) => ({ ...current, [order.id]: '' }))
          if (response.status === 409) await loadOrders()
          return
        }
        if (response.status === 409) await loadOrders()
        throw new Error(message)
      }
      setOrders((current) => current.map((entry) => entry.id === order.id ? result as CustomerOrder : entry))
      setOtpInputs((current) => ({ ...current, [order.id]: '' }))
      setTransitionNotes((current) => ({ ...current, [order.id]: '' }))
      if (declining) navigate('/dashboard/orders?status=completed')
      if (verifyingDelivery) navigate(`/dashboard/orders/${order.id}/delivered`)
    } catch (requestError) {
      const message = requestError instanceof Error ? requestError.message : 'Could not update order status.'
      if (status === 'delivered') {
        setDeliveryVerificationFeedback({ orderId: order.id, message })
        setOtpInputs((current) => ({ ...current, [order.id]: '' }))
      } else {
        setError(message)
      }
    } finally {
      setSavingId(null)
    }
  }

  const updateDeliveryCode = (orderIdValue: number, rawValue: string) => {
    const code = rawValue.replace(/\D/g, '').slice(0, 6)
    setOtpInputs((current) => ({ ...current, [orderIdValue]: code }))
  }

  const queueCounts = {
    pending: orders.filter((order) => ownerOrderQueueStatuses.pending.includes(order.status)).length,
    in_progress: orders.filter((order) => ownerOrderQueueStatuses.in_progress.includes(order.status)).length,
    completed: orders.filter((order) => ownerOrderQueueStatuses.completed.includes(order.status)).length,
  }
  const visibleOrders = orderId
    ? orders.filter((order) => order.id === Number(orderId))
    : orders.filter((order) => {
      const matchesStatus = ownerOrderQueueStatuses[queueFilter].includes(order.status)
      const matchesSearch = !search.trim() || `${order.orderNumber} ${order.customerName ?? ''} ${order.customerPhone ?? ''}`.toLowerCase().includes(search.trim().toLowerCase())
      return matchesStatus && matchesSearch
    })
  const selectedOrder = orderId ? visibleOrders[0] : undefined

  return (
    <section className={`pharmacy-page-content${orderId ? '' : ' o07-orders-screen'}`}>
      {(!orderId || (
        selectedOrder &&
        selectedOrder.status !== 'pending' &&
        selectedOrder.status !== 'declined' &&
        !ownerOrderQueueStatuses.in_progress.includes(selectedOrder.status)
      )) && (
        <div className="pharmacy-page-heading o07-orders-heading">
          <div>{orderId && <BackButton fallback={`/dashboard/orders?status=${selectedOrder && ownerOrderQueueStatuses.completed.includes(selectedOrder.status) ? 'completed' : orderId ? 'in_progress' : 'pending'}`} />}<h3>{orderId ? 'Order fulfillment' : 'Online orders'}</h3><p>{orderId ? 'Review this order, update its status, and verify delivery.' : 'Review and fulfill orders placed with your pharmacy.'}</p></div>
          {orderId ? <span className="count-badge">{orders.filter((order) => !ownerOrderQueueStatuses.completed.includes(order.status)).length} active</span> : (
            <div className="o07-heading-actions">
              <button type="button" className="o07-refresh-button" onClick={() => void refreshOrders()} disabled={refreshing} aria-label="Refresh pharmacy orders">
                <RefreshCw className={`icon${refreshing ? ' c15-refreshing' : ''}`} aria-hidden="true" />
                {refreshing ? 'Refreshing…' : 'Refresh'}
              </button>
            </div>
          )}
        </div>
      )}
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      {!orderId && (
        <div className="o07-order-controls">
          <div className="c15-order-filter-tabs" role="group" aria-label="Filter pharmacy order queue">
            {([
              ['pending', 'Pending'],
              ['in_progress', 'In progress'],
              ['completed', 'Completed'],
            ] as const).map(([status, label]) => (
              <button
                type="button"
                className={queueFilter === status ? 'active' : ''}
                key={status}
                aria-pressed={queueFilter === status}
                onClick={() => setSearchParams({ status })}
              >
                {label}<small>{queueCounts[status]}</small>
              </button>
            ))}
          </div>
          <label className="o07-order-search"><Search className="icon" aria-hidden="true" /><input type="search" aria-label="Search orders by order number or customer" placeholder="Search order or customer…" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        </div>
      )}
      {loading && !hasLoadedOrders ? <div className="empty-state-card compact-empty">Loading pharmacy orders…</div>
        : !hasLoadedOrders ? <div className="empty-state-card compact-empty o07-load-error"><h2>Orders could not be loaded</h2><p>Check your connection and retry. The queue is not showing sample data.</p><button type="button" className="accept-action" onClick={() => void refreshOrders()} disabled={refreshing}>{refreshing ? 'Retrying…' : 'Retry'}</button></div>
          : selectedOrder && orderView === 'decline' ? (
            selectedOrder.status === 'pending' ? (
              <OwnerOrderDeclineScreen
                order={selectedOrder}
                saving={savingId === selectedOrder.id}
                onConfirm={(reason) => void updateStatus(selectedOrder, 'declined', reason)}
              />
            ) : selectedOrder.status === 'declined' ? (
              <OwnerOrderDeclinedScreen order={selectedOrder} />
            ) : (
              <section className="o11-decline-screen" role="status">
                <h2>This order can no longer be declined.</h2>
                <p>Its current status is {orderStatusLabelForOrder(selectedOrder, selectedOrder.status)}.</p>
                <button type="button" className="o11-back-action" onClick={() => navigate(`/dashboard/orders/${selectedOrder.id}`)}>
                  Return to order
                </button>
              </section>
            )
          )
          : selectedOrder && orderView === 'progress' && !ownerOrderQueueStatuses.in_progress.includes(selectedOrder.status) ? (
            <section className="o32-progress-unavailable" role="status">
              <h2>This order is not in fulfillment.</h2>
              <p>Current status: {orderStatusLabelForOrder(selectedOrder, selectedOrder.status)}. Review pending orders separately or return to the order queue.</p>
              <button type="button" className="o32-back-queue" onClick={() => navigate('/dashboard/orders?status=in_progress')}>Back to order queue</button>
            </section>
          )
          : selectedOrder?.status === 'pending' && orderView !== 'handoff' && orderView !== 'delivered' && orderView !== 'progress' ? (
            <OwnerOrderReviewScreen
              order={selectedOrder}
              saving={savingId === selectedOrder.id}
              onAccept={() => void updateStatus(selectedOrder, 'accepted')}
              onOpenDecline={() => navigate(`/dashboard/orders/${selectedOrder.id}/decline`)}
            />
          )           : selectedOrder?.status === 'declined' && orderView !== 'handoff' ? (
            <OwnerOrderDeclinedScreen order={selectedOrder} />
          )
          : selectedOrder && orderView === 'delivered' ? (
            selectedOrder.status === 'delivered' ? (
              <OwnerOrderDeliveredScreen order={selectedOrder} />
            ) : (
              <section className="o33-delivered-screen" role="status">
                <h2>Delivery has not been verified for this order.</h2>
                <button type="button" className="o11-queue-button" onClick={() => navigate(`/dashboard/orders/${selectedOrder.id}`)}>
                  Return to order
                </button>
              </section>
            )
          )
          : selectedOrder && orderView === 'handoff' ? (
            <Navigate
              to={`/dashboard/orders/${selectedOrder.id}${selectedOrder.status === 'delivered' ? '/delivered' : ''}`}
              replace
            />
          )
          : selectedOrder && ownerOrderQueueStatuses.in_progress.includes(selectedOrder.status) ? (
            <OwnerOrderFulfillmentScreen
              order={selectedOrder}
              progressView={orderView === 'progress'}
              saving={savingId === selectedOrder.id}
              note={transitionNotes[selectedOrder.id] ?? ''}
              handoffCode={otpInputs[selectedOrder.id] ?? ''}
              handoffFeedback={deliveryVerificationFeedback?.orderId === selectedOrder.id ? deliveryVerificationFeedback : null}
              onNoteChange={(value) => setTransitionNotes((current) => ({ ...current, [selectedOrder.id]: value }))}
              onAdvance={(status) => void updateStatus(selectedOrder, status)}
              onVerifyHandoff={() => void updateStatus(selectedOrder, 'delivered')}
              onHandoffCodeChange={(value) => updateDeliveryCode(selectedOrder.id, value)}
            />
          )
          : visibleOrders.length ? (
        <div className={`owner-orders-list${orderId ? '' : ' o07-orders-list'}`}>{visibleOrders.map((order) => (
          <article className="owner-order-card" key={order.id}>
            <header><div><small>{orderId ? 'ORDER ID' : 'ORDER'}</small><strong>{order.orderNumber}</strong></div><span className={`order-status-pill ${order.status}`}>{orderStatusLabel[order.status] ?? order.status}</span></header>
            {orderId ? <>
              <p className="owner-order-meta">Placed {new Date(order.createdAt).toLocaleString()} · {formatOwnerCurrency(order.total)}</p>
              <p className="owner-order-customer">{order.customerName || 'Customer'}{order.customerPhone ? ` · ${order.customerPhone}` : ''}</p>
              <div className="owner-order-items">{order.items.map((item) => <div key={`${order.id}-${item.medicineId}`}><span>{item.name} × {formatOrderItemQuantity(item)}{item.prescriptionRequired && <small> · Prescription #{item.prescriptionId} approved</small>}</span><strong>{formatOwnerCurrency(item.lineTotal)}</strong></div>)}</div>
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
                  {request.refundStatus === 'pending_reconciliation' && <small>Refund {formatOwnerCurrency(request.refundAmount)} is awaiting provider reconciliation.</small>}
                </div>
              )
              ))}
            </> : <>
              <p className="o07-order-date">Placed {new Date(order.createdAt).toLocaleString()}</p>
              <div className="o07-order-details">
                <span><ShoppingBag className="icon" aria-hidden="true" /> {order.items.length} {order.items.length === 1 ? 'item' : 'items'}</span>
                <span>{order.fulfillmentMethod === 'pickup' ? 'Pickup' : 'Delivery'} · {order.paymentMethod === 'Cash on Delivery' ? 'COD' : order.paymentMethod === 'UPI Payment' ? 'UPI' : order.paymentMethod}</span>
              </div>
              <div className="o07-order-customer"><span>{order.customerName || 'Customer'}{order.customerPhone ? ` · ${order.customerPhone}` : ''}</span><strong>{formatOwnerCurrency(order.total)}</strong></div>
              <button
                type="button"
                className="o07-order-action"
                onClick={() => navigate(
                  queueFilter === 'in_progress' && order.status === 'accepted'
                    ? `/dashboard/orders/${order.id}/progress`
                    : `/dashboard/orders/${order.id}`,
                )}
              >
                {queueFilter === 'pending'
                  ? 'Review order'
                  : queueFilter === 'completed'
                    ? 'View order'
                    : order.status === 'accepted'
                      ? 'View accepted progress'
                      : 'Open fulfillment'}
                <ArrowUpRight className="icon" aria-hidden="true" />
              </button>
            </>}
          </article>
        ))}</div>
      ) : <div className="empty-state-card orders-empty-state"><span className="empty-state-icon-wrap"><ShoppingBag className="icon" /></span><h2>{orderId ? 'Order not found' : queueFilter === 'pending' ? 'No pending orders' : queueFilter === 'in_progress' ? 'No orders in progress' : 'No completed orders'}</h2><p>{orderId ? 'This order is not part of your pharmacy account.' : 'Orders in this queue will appear here when their status changes.'}</p></div>}
    </section>
  )
}

function PharmacyPrescriptionScreen({ token }: { token: string }) {
  const navigate = useNavigate()
  const [access, setAccess] = useState<PrescriptionReviewAccess | null>(null)
  const [prescriptions, setPrescriptions] = useState<PrescriptionRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [queueOpen, setQueueOpen] = useState(false)

  const loadPrescriptions = useCallback(async () => {
    setLoading(true)
    try {
      const accessResponse = await ownerApiFetch('/api/owner/prescriptions/access', token)
      const accessResult = await accessResponse.json() as PrescriptionReviewAccess & { error?: string }
      if (!accessResponse.ok) throw new Error(accessResult.error || 'Could not verify prescription review access.')
      if (typeof accessResult.reviewAuthorized !== 'boolean' ||
          typeof accessResult.secureDocumentUploadsAvailable !== 'boolean') {
        throw new Error('The prescription access response was not valid.')
      }
      setAccess(accessResult)
      if (!accessResult.reviewAuthorized) {
        setPrescriptions([])
        setQueueOpen(false)
        setError('')
        return
      }

      const response = await ownerApiFetch('/api/owner/prescriptions', token)
      const result = await response.json()
      if (response.status === 403) {
        setAccess({
          ...accessResult,
          reviewAuthorized: false,
          restrictionReason: result.error || 'Prescription review access is restricted.',
        })
        setPrescriptions([])
        setQueueOpen(false)
        setError('')
        return
      }
      if (!response.ok) throw new Error(result.error || 'Could not load prescription reviews.')
      if (!Array.isArray(result)) throw new Error('The prescription review response was not valid.')
      setPrescriptions(result as PrescriptionRecord[])
      setError('')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load prescription reviews.')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    // Load only after checking the server-authorized pharmacist identity.
    // oxlint-disable-next-line react/set-state-in-effect
    void loadPrescriptions()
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

  const secureDocumentAvailable = prescriptions.some((item) =>
    item.documentAvailable && (item.status === 'pending' || item.status === 'correction_required'),
  )
  const reviewAvailability = loading
    ? 'Checking'
    : access?.reviewAuthorized && secureDocumentAvailable
      ? 'Available'
      : 'Restricted'

  return (
    <section className="o30-clinical-screen">
      <header className="o30-screen-heading">
        <div><span>PHARMACY WORKSPACE</span><h1>Prescription review</h1></div>
      </header>
      <article className="o30-clinical-access">
        <span>CLINICAL ACCESS</span>
        <ShieldCheck className="icon" aria-hidden="true" />
        <h2>Verified pharmacist only</h2>
        <p>Prescription review requires a verified role and secure document handling.</p>
      </article>
      <section className="o30-review-availability" aria-live="polite">
        <div><h2>Review availability</h2><span className={`o30-access-status ${reviewAvailability.toLowerCase()}`}>{reviewAvailability}</span></div>
        <p>{loading
          ? 'Checking pharmacy authorization and secure documents…'
          : access?.reviewAuthorized
            ? secureDocumentAvailable
              ? 'A secure prescription document is available for authorized review.'
              : 'No prescription document is available for review.'
            : access?.restrictionReason || 'Prescription review is restricted to the verified pharmacist for this pharmacy.'}</p>
      </section>
      {!access?.secureDocumentUploadsAvailable && (
        <aside className="o30-scanner-warning" role="note">
          <BadgeAlert className="icon" aria-hidden="true" />
          <span>
            {access?.secureDocumentUploadsBlocker
              ? `On this deployment, document uploads are disabled because malware scanning is unavailable. ${access.secureDocumentUploadsBlocker}`
              : 'Secure document uploads require malware scanning. Uploads fail closed when scanning is unavailable.'}
            {' '}Do not dispense restricted medicines based on enquiries.
          </span>
        </aside>
      )}
      {access?.secureDocumentUploadsAvailable && (
        <p className="o30-boundary-note">Customer enquiries remain separate from prescription review and never authorize dispensing.</p>
      )}
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      {error && <button type="button" className="o30-secondary-action" onClick={() => void loadPrescriptions()} disabled={loading}>Retry access check</button>}
      <button
        type="button"
        className="o30-primary-action"
        disabled={loading || !access?.reviewAuthorized || !secureDocumentAvailable}
        onClick={() => setQueueOpen((open) => !open)}
      >
        {queueOpen ? 'Close review queue' : 'Open review queue'}
      </button>
      <button type="button" className="o30-secondary-action" onClick={() => navigate('/dashboard/more')}>Back to workspace</button>
      {queueOpen && access?.reviewAuthorized && (
        <section className="o30-queue-panel" aria-label="Prescription review queue">
          <div className="pharmacy-page-heading">
            <div><h3>Prescription verification queue</h3><p>Review the secure document, patient and prescriber details, requested medicines, and applicable legal requirements.</p></div>
            <span className="count-badge">{prescriptions.filter((item) => item.status === 'pending' || item.status === 'correction_required').length} awaiting review</span>
          </div>
          <p className="prescription-privacy-note">Documents are retrieved only through authenticated, no-cache endpoints. Prescription decisions do not change pharmacy enquiries.</p>
          {prescriptions.length ? (
            <div className="prescription-review-list">
              {prescriptions.map((prescription) => (
                <PrescriptionReviewCard key={prescription.id} prescription={prescription} token={token} onReview={review} />
              ))}
            </div>
          ) : <div className="empty-state-card compact-empty">No prescriptions are waiting for your pharmacy.</div>}
        </section>
      )}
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
  const navigate = useNavigate()
  const inventoryFilter = searchParams.get('filter')
  const [inventorySummary, setInventorySummary] = useState<OwnerInventorySummary | null>(null)
  const [inventorySummaryError, setInventorySummaryError] = useState('')
  const editScreenActive = searchParams.get('view') === 'edit'
  const editIdValue = searchParams.get('medicineId')
  const editMedicineId = editIdValue && /^[1-9]\d*$/.test(editIdValue) ? Number(editIdValue) : null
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
    manufacturingDate: '',
    expiryDate: '',
  })
  const [receiptError, setReceiptError] = useState('')
  const [receiptSaving, setReceiptSaving] = useState(false)
  const [batchRecords, setBatchRecords] = useState<Record<number, InventoryBatch[]>>({})
  const [expandedBatchMedicineId, setExpandedBatchMedicineId] = useState<number | null>(null)
  const [batchLoadingMedicineId, setBatchLoadingMedicineId] = useState<number | null>(null)
  const [batchLoadError, setBatchLoadError] = useState<{ medicineId: number; message: string } | null>(null)
  const [inventoryAuditNotice, setInventoryAuditNotice] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [listingActive, setListingActive] = useState(false)
  const [stepError, setStepError] = useState('')
  const [inventorySearch, setInventorySearch] = useState('')
  const [inventoryCategory, setInventoryCategory] = useState('All categories')
  const [categoryFilterOpen, setCategoryFilterOpen] = useState(false)
  const [stockToolsOpen, setStockToolsOpen] = useState(false)
  const [showStockMovements, setShowStockMovements] = useState(false)
  const [selectedInventoryItemId, setSelectedInventoryItemId] = useState<number | null>(null)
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
    setLoading(true)
    setError('')
    setInventorySummary(null)
    setInventorySummaryError('')
    try {
      const readinessResponse = await apiFetch('/api/health/ready', { cache: 'no-store' })
      if (!readinessResponse.ok) {
        console.error('Inventory API readiness check failed:', {
          status: readinessResponse.status,
          code: 'SERVICE_NOT_READY',
        })
        if (readinessResponse.status === 404) {
          throw new Error('The inventory service needs an update before it can load. Retry shortly or contact support.')
        }
        throw new Error('Inventory is temporarily unavailable. Check your connection and retry.')
      }
      const readiness = await readinessResponse.json() as { apiContractVersion?: string }
      if (readiness.apiContractVersion !== __PHARMA_API_CONTRACT_VERSION__) {
        console.error('Inventory API contract mismatch:', {
          expected: __PHARMA_API_CONTRACT_VERSION__,
          received: readiness.apiContractVersion ?? null,
        })
        throw new Error('The inventory service needs an update before it can load. Retry shortly or contact support.')
      }
      const [response, movementsResponse, summaryResponse] = await Promise.all([
        ownerApiFetch('/api/owner/medicines', token),
        ownerApiFetch('/api/owner/stock-movements', token),
        ownerApiFetch('/api/owner/inventory/summary', token),
      ])
      const [result, movementResult] = await Promise.all([
        response.json() as Promise<InventoryRecord[]>,
        movementsResponse.json() as Promise<StockMovement[]>,
      ])
      if (!response.ok || !movementsResponse.ok) {
        console.error('Inventory API request failed:', {
          medicinesStatus: response.status,
          movementsStatus: movementsResponse.status,
          summaryStatus: summaryResponse.status,
          apiContractVersion: readiness.apiContractVersion,
        })
        throw new Error('Could not load inventory data. Check your connection and retry.')
      }
      setInventory(result)
      setMovements(movementResult)
      if (!summaryResponse.ok) {
        console.error('Inventory summary request failed:', {
          status: summaryResponse.status,
          apiContractVersion: readiness.apiContractVersion,
        })
        setInventorySummaryError(summaryResponse.status === 404
          ? 'Inventory totals are unavailable because the inventory service is out of date. Retry after the service is updated.'
          : 'Inventory totals could not be loaded. Check your connection and retry.')
        return
      }
      const summaryResult: unknown = await summaryResponse.json()
      if (!isOwnerInventorySummary(summaryResult)) {
        console.error('Inventory summary response did not match the API contract.')
        setInventorySummaryError('Inventory totals could not be verified. Check your connection and retry.')
        return
      }
      setInventorySummary(summaryResult)
      setError('')
    } catch (requestError) {
      console.error('Inventory data load failed:', {
        name: requestError instanceof Error ? requestError.name : 'UnknownError',
      })
      setError(requestError instanceof SyntaxError
        ? 'Could not load inventory data. Check your connection and retry.'
        : requestError instanceof Error
          ? requestError.message
          : 'Could not load inventory data. Check your connection and retry.')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    // This effect synchronizes the screen with inventory stored by the API.
    // oxlint-disable-next-line react/set-state-in-effect
    void loadInventory()
  }, [loadInventory])

  const editScreenMedicine = editMedicineId !== null && Number.isSafeInteger(editMedicineId)
    ? inventory.find((item) => item.id === editMedicineId) ?? null
    : null

  useEffect(() => {
    if (!editScreenActive || loading || !editScreenMedicine || editingId === editScreenMedicine.id) return
    // oxlint-disable-next-line react/set-state-in-effect
    setEditingId(editScreenMedicine.id)
    setListingActive(editScreenMedicine.available)
    setSelectedImage(null)
    setStepError('')
    setForm(medicineFormFromInventory(editScreenMedicine))
  }, [editScreenActive, editScreenMedicine, editingId, loading])

  useEffect(() => {
    let cancelled = false
    const filter = inventoryFilter
    if (!['low-stock', 'out-of-stock', 'expiring', 'expired'].includes(filter ?? '')) return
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
            : filter === 'expired'
              ? (result.unsellableBatches ?? [])
                .filter((batch) => batch.reason === 'expired')
                .map((batch) => batch.medicineId)
              : result.expiringBatches
                .filter((batch) => {
                  const days = Number(searchParams.get('days'))
                  const withinDays = [7, 30, 90].includes(days) ? days : 30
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
    setListingActive(item.available)
    setSelectedImage(null)
    setStepError('')
    setForm(medicineFormFromInventory(item))
    const nextParams = new URLSearchParams(searchParams)
    nextParams.set('view', 'edit')
    nextParams.set('medicineId', String(item.id))
    nextParams.delete('mode')
    nextParams.delete('returnView')
    setSearchParams(nextParams)
  }

  const closeMedicineEditor = () => {
    setForm(null)
    setEditingId(null)
    setSelectedImage(null)
    setStepError('')
    if (editScreenActive) {
      const nextParams = new URLSearchParams(searchParams)
      nextParams.delete('view')
      nextParams.delete('medicineId')
      nextParams.delete('mode')
      nextParams.delete('returnView')
      setSearchParams(nextParams, { replace: true })
    }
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
      manufacturingDate: '',
      expiryDate: '',
    })
    setReceiptError('')
  }

  const loadBatchRecords = useCallback(async (item: InventoryRecord): Promise<InventoryBatch[] | null> => {
    if (batchRecords[item.id]) return batchRecords[item.id]
    setBatchLoadError(null)
    setBatchLoadingMedicineId(item.id)
    try {
      const response = await ownerApiFetch(`/api/owner/medicines/${item.id}/batches`, token)
      const result = await response.json() as InventoryBatch[] | { error?: string }
      if (!response.ok || !Array.isArray(result)) {
        throw new Error('error' in result ? result.error || 'Could not load batch history.' : 'Could not load batch history.')
      }
      setBatchRecords((current) => ({ ...current, [item.id]: result }))
      return result
    } catch (requestError) {
      setBatchLoadError({
        medicineId: item.id,
        message: requestError instanceof Error ? requestError.message : 'Could not load batch history.',
      })
      return null
    } finally {
      setBatchLoadingMedicineId((current) => current === item.id ? null : current)
    }
  }, [batchRecords, token])

  const openBatchScreen = (item: InventoryRecord) => {
    const nextParams = new URLSearchParams(searchParams)
    if (editScreenActive) nextParams.set('returnView', 'edit')
    nextParams.set('view', 'batches')
    nextParams.set('medicineId', String(item.id))
    setBatchLoadError(null)
    setSearchParams(nextParams)
  }

  const batchScreenActive = searchParams.get('view') === 'batches'
  const adjustmentScreenActive = searchParams.get('view') === 'adjustment'
  const adjustmentScreenMode = searchParams.get('mode') === 'count' ? 'count' : 'adjustment'
  const batchScreenIdValue = searchParams.get('medicineId')
  const batchScreenMedicineId = batchScreenIdValue && /^[1-9]\d*$/.test(batchScreenIdValue)
    ? Number(batchScreenIdValue)
    : null
  const batchScreenMedicine = batchScreenMedicineId !== null && Number.isSafeInteger(batchScreenMedicineId)
    ? inventory.find((item) => item.id === batchScreenMedicineId) ?? null
    : null
  const batchScreenRecordsLoaded = Boolean(
    batchScreenMedicine && Object.hasOwn(batchRecords, batchScreenMedicine.id),
  )
  const batchScreenHasError = Boolean(
    batchScreenMedicine && batchLoadError?.medicineId === batchScreenMedicine.id,
  )
  const batchScreenRecords = batchScreenMedicine ? batchRecords[batchScreenMedicine.id] ?? [] : []
  const batchScreenPhysicalTotal = batchScreenRecords.reduce((total, batch) => total + batch.quantityRemaining, 0)
  const batchScreenSellableTotal = batchScreenRecords.reduce((total, batch) => total + batch.sellableQuantity, 0)

  useEffect(() => {
    if (batchScreenActive && batchScreenMedicine) {
      // oxlint-disable-next-line react/set-state-in-effect
      void loadBatchRecords(batchScreenMedicine)
    }
  }, [batchScreenActive, batchScreenMedicine, loadBatchRecords])

  const closeBatchScreen = () => {
    const nextParams = new URLSearchParams(searchParams)
    if (nextParams.get('returnView') === 'edit') {
      nextParams.set('view', 'edit')
    } else {
      nextParams.delete('view')
      nextParams.delete('medicineId')
    }
    nextParams.delete('returnView')
    setSearchParams(nextParams, { replace: true })
  }

  const openStockAdjustment = (item: InventoryRecord, mode: 'adjustment' | 'count' = 'adjustment') => {
    const nextParams = new URLSearchParams(searchParams)
    if (searchParams.get('view') === 'batches') {
      const parentView = searchParams.get('returnView')
      if (parentView) nextParams.set('parentView', parentView)
      nextParams.set('returnView', 'batches')
    } else {
      nextParams.delete('returnView')
      nextParams.delete('parentView')
    }
    nextParams.set('view', 'adjustment')
    nextParams.set('medicineId', String(item.id))
    nextParams.set('mode', mode)
    setBatchLoadError(null)
    setSearchParams(nextParams)
  }

  const closeInventoryAdjustment = () => {
    const nextParams = new URLSearchParams(searchParams)
    if (nextParams.get('returnView') === 'batches') {
      nextParams.set('view', 'batches')
      const parentView = nextParams.get('parentView')
      if (parentView) nextParams.set('returnView', parentView)
      else nextParams.delete('returnView')
    } else {
      nextParams.delete('view')
      nextParams.delete('medicineId')
    }
    nextParams.delete('mode')
    nextParams.delete('parentView')
    setSearchParams(nextParams, { replace: true })
  }

  const handleInventoryAuditSaved = async (
    medicineId: number,
    mode: 'adjustment' | 'count',
    sessionId: string,
    authorizer: string,
  ) => {
    setBatchRecords((current) => {
      const next = { ...current }
      delete next[medicineId]
      return next
    })
    setExpandedBatchMedicineId(null)
    setInventoryAuditNotice(`${mode === 'count' ? 'Count' : 'Adjustment'} ${sessionId} recorded by ${authorizer}.`)
    closeInventoryAdjustment()
    await loadInventory()
    onCatalogChange()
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
          manufacturingDate: receiptForm.manufacturingDate || null,
          expiryDate: receiptForm.expiryDate,
        }),
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not record this stock receipt.')

      const receivedMedicineId = receiptMedicine.id
      setReceiptMedicine(null)
      setReceiptForm({ supplierName: '', batchNumber: '', quantityReceived: '', purchasePrice: '', manufacturingDate: '', expiryDate: '' })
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
    const mrp = form.mrp.trim() ? Number(form.mrp) : null
    const purchasePrice = form.purchasePrice.trim() ? Number(form.purchasePrice) : null
    if (!Number.isFinite(price) || price < 0 || price > 9999999999.99
      || Math.abs(price * 100 - Math.round(price * 100)) > 0.000001) {
      setStepError('Enter a non-negative sale price with no more than two decimal places.')
      return
    }
    if ((editingId === null && (!form.stock.trim() || !Number.isSafeInteger(stock) || stock < 0))
      || !Number.isSafeInteger(reorderLevel) || reorderLevel < 0) {
      setStepError('Enter the actual opening stock quantity and a non-negative whole-number reorder level.')
      return
    }
    if (editingId === null && stock > 0 && !form.batchNumber.trim()) {
      setStepError('Enter the actual batch number printed on the product before recording opening stock.')
      return
    }
    if (editingId === null && stock > 0 && !form.expiry.trim()) {
      setStepError('Enter the batch expiry date before recording opening stock.')
      return
    }
    if (!Number.isFinite(gstRate) || gstRate < 0 || gstRate > 100
      || Math.abs(gstRate * 100 - Math.round(gstRate * 100)) > 0.000001) {
      setStepError('GST rate must be between 0 and 100 with no more than two decimal places.')
      return
    }
    if (mrp !== null && (!Number.isFinite(mrp) || mrp < price || mrp > 9999999999.99
      || Math.abs(mrp * 100 - Math.round(mrp * 100)) > 0.000001)) {
      setStepError('MRP must be at least the sale price and have no more than two decimal places.')
      return
    }
    if (purchasePrice !== null && (!Number.isFinite(purchasePrice) || purchasePrice < 0
      || purchasePrice > 9999999999.99
      || Math.abs(purchasePrice * 100 - Math.round(purchasePrice * 100)) > 0.000001)) {
      setStepError('Purchase cost must be non-negative with no more than two decimal places.')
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
        body: JSON.stringify(editingId ? {
          catalogueProductId: form.catalogueProductId,
          name: form.name,
          category: form.category,
          pack: form.pack,
          brandName: form.brandName,
          genericName: form.genericName,
          composition: form.composition,
          barcode: form.barcode,
          strength: form.strength,
          dosageForm: form.dosageForm,
          packQuantity: Number(form.packQuantity),
          packUnit: form.packUnit,
          price,
          mrp,
          sku: form.sku,
          manufacturer: form.manufacturer,
          gstRate,
          hsnCode: form.hsnCode,
          prescriptionRequired: form.prescriptionRequired,
          description: form.description,
          imageUrl,
          isActive: listingActive,
        } : {
          ...form,
          packQuantity: Number(form.packQuantity),
          imageUrl,
          price,
          mrp,
          purchasePrice,
          stock,
          reorderLevel,
          gstRate,
          manufacturingDate: form.manufacturingDate || null,
          expiry: form.expiry || null,
        }),
      })
      const result = await response.json() as {
        error?: string
        code?: string
        existingMedicineId?: number
        existingMedicineName?: string
      } & Partial<InventoryRecord>
      const duplicateId = result.existingMedicineId
      if (!response.ok && response.status === 409 &&
          result.code === 'DUPLICATE_MEDICINE_LISTING' &&
          typeof duplicateId === 'number' && Number.isSafeInteger(duplicateId) &&
          editingId === null) {
        const existingMedicine = inventory.find((item) => item.id === duplicateId)
        setForm(null)
        setSelectedImage(null)
        setSelectedInventoryItemId(duplicateId)
        setInventoryAuditNotice(`${result.existingMedicineName || 'This medicine'} is already listed. Use its batch tools to receive more stock.`)
        if (existingMedicine) openBatchScreen(existingMedicine)
        return
      }
      if (!response.ok) throw new Error(result.error || 'Could not save medicine.')
      const saved = result as InventoryRecord
      setInventory((current) => editingId
        ? current.map((item) => item.id === saved.id ? saved : item)
        : [...current, saved].sort((a, b) => a.name.localeCompare(b.name)))
      setSelectedInventoryItemId(saved.id)
      onCatalogChange()
      void loadInventory()
      setForm(null)
      setSelectedImage(null)
      setEditingId(null)
      setStepError('')
      if (editScreenActive) {
        const nextParams = new URLSearchParams(searchParams)
        nextParams.delete('view')
        nextParams.delete('medicineId')
        nextParams.delete('mode')
        nextParams.delete('returnView')
        setSearchParams(nextParams, { replace: true })
      }
    } catch (requestError) {
      const message = requestError instanceof Error ? requestError.message : 'Could not save medicine.'
      setError(message)
      setStepError(message)
    } finally {
      setSaving(false)
    }
  }

  const removeMedicine = async (item: InventoryRecord) => {
    if (!window.confirm(`Archive ${item.name}? It will no longer be listed for sale; inventory history will be retained.`)) return
    try {
      const response = await ownerApiFetch(`/api/owner/medicines/${item.id}/deactivate`, token, { method: 'POST' })
      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Could not archive medicine.')
      }
      setInventory((current) => current.map((entry) => entry.id === item.id
        ? { ...entry, available: false, availableQuantity: 0 }
        : entry))
      onCatalogChange()
      setError('')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not archive medicine.')
    }
  }

  const activateMedicine = async (item: InventoryRecord) => {
    try {
      const response = await ownerApiFetch(`/api/owner/medicines/${item.id}/activate`, token, { method: 'POST' })
      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Could not reactivate medicine.')
      }
      setInventory((current) => current.map((entry) => entry.id === item.id ? { ...entry, available: true } : entry))
      setSearchParams({})
      await loadInventory()
      onCatalogChange()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not reactivate medicine.')
    }
  }

  const inventoryCategories = ['All categories', ...new Set(inventory.map((item) => item.category).sort())]
  const hasAlertFilter = ['low-stock', 'out-of-stock', 'expiring', 'expired'].includes(inventoryFilter ?? '')
  const alertFilterKey = `${inventoryFilter}:${searchParams.get('days') ?? ''}`
  const alertFilterLoading = hasAlertFilter && alertMedicineFilter?.key !== alertFilterKey
  const inventoryFilterLabel = inventoryFilter === 'low-stock' ? 'Low-stock medicines'
    : inventoryFilter === 'out-of-stock' ? 'Out-of-stock medicines'
      : inventoryFilter === 'expiring' ? `Batches expiring within ${[7, 30, 90].includes(Number(searchParams.get('days'))) ? searchParams.get('days') : 30} days`
      : inventoryFilter === 'expired' ? 'Medicines with expired stock'
      : inventoryFilter === 'in-stock' ? 'In-stock medicines'
      : inventoryFilter === 'prescription-required' ? 'Prescription-required medicines'
        : inventoryFilter === 'inactive' ? 'Inactive medicines'
          : ''
  const visibleInventory = inventory.filter((item) => {
    const matchesCategory = inventoryCategory === 'All categories' || item.category === inventoryCategory
    const matchesSearch = !inventorySearch.trim() || `${item.name} ${item.brandName ?? ''} ${item.genericName ?? ''} ${item.strength ?? ''} ${item.dosageForm ?? ''} ${item.sku ?? ''} ${item.barcode ?? ''} ${item.batchNumber ?? ''} ${item.manufacturer ?? ''}`.toLowerCase().includes(inventorySearch.trim().toLowerCase())
    const matchesAlert = !hasAlertFilter || (alertMedicineFilter?.key === alertFilterKey && alertMedicineFilter.ids.includes(item.id))
    const matchesListingState = inventoryFilter === 'inactive' ? !item.available : item.available
    const sellableQuantity = item.available ? item.availableQuantity : 0
    const matchesStock = inventoryFilter !== 'in-stock' || sellableQuantity > 0
    const matchesPrescription = inventoryFilter !== 'prescription-required' || item.prescriptionRequired
    return matchesCategory && matchesSearch && matchesAlert && matchesListingState && matchesStock && matchesPrescription
  })
  const selectedInventoryItem = visibleInventory.find((item) => item.id === selectedInventoryItemId) ?? visibleInventory[0]

  const setInventoryView = (filter: string | null) => {
    if (filter === 'expiring') {
      setSearchParams({ filter, days: '30' })
    } else if (filter) {
      setSearchParams({ filter })
    } else {
      setSearchParams({})
    }
  }

  if (editScreenActive) {
    if (loading) return <section className="o31-edit-screen"><div className="empty-state-card compact-empty">Loading pharmacy catalog…</div></section>
    if (!editScreenMedicine || !form || editingId !== editScreenMedicine.id) {
      return (
        <section className="o31-edit-screen">
          <div className="empty-state-card compact-empty" role={error ? 'alert' : 'status'}>
            <h2>{error ? 'Medicine details unavailable' : 'Medicine not found'}</h2>
            <p>{error || 'This medicine is not available in your pharmacy inventory.'}</p>
            {error && <button type="button" className="o31-secondary-action" onClick={() => void loadInventory()}>Retry</button>}
            <button type="button" className="o31-secondary-action" onClick={closeMedicineEditor}>Back to inventory</button>
          </div>
        </section>
      )
    }

    return (
      <section className="o31-edit-screen">
        <header className="o31-screen-heading">
          <button type="button" className="o31-back-action" onClick={closeMedicineEditor}><ArrowLeft className="icon" /> Inventory</button>
          <div><span>PHARMACY WORKSPACE</span><h1>Edit medicine</h1></div>
        </header>
        {error && <p className="owner-form-error" role="alert">{error}</p>}
        <form className="o31-edit-form" onSubmit={saveMedicine}>
          {stepError && <p className="medicine-editor-error" role="alert">{stepError}</p>}
          <div className="o31-form-section-title">
            <strong>Medicine identity</strong>
            <span>{form.catalogueProductId !== null ? 'Approved catalogue details are read-only.' : 'Edit product details as printed on the pack.'}</span>
          </div>
          <label>Medicine name
            <input maxLength={200} required readOnly={form.catalogueProductId !== null} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </label>
          <label>Generic ingredient
            <input maxLength={200} required readOnly={form.catalogueProductId !== null} value={form.genericName} onChange={(event) => setForm({ ...form, genericName: event.target.value })} />
          </label>
          <label>Composition
            <input maxLength={500} readOnly={form.catalogueProductId !== null} value={form.composition} onChange={(event) => setForm({ ...form, composition: event.target.value })} />
          </label>
          <label>Brand
            <input maxLength={200} required readOnly={form.catalogueProductId !== null} value={form.brandName} onChange={(event) => setForm({ ...form, brandName: event.target.value })} />
          </label>
          <div className="o31-edit-field-pair">
            <label>Strength
              <input maxLength={200} required readOnly={form.catalogueProductId !== null} value={form.strength} onChange={(event) => setForm({ ...form, strength: event.target.value })} />
            </label>
            <label>Dosage form
              <select required disabled={form.catalogueProductId !== null} value={form.dosageForm} onChange={(event) => setForm({ ...form, dosageForm: event.target.value })}>
                <option value="">Choose dosage form</option>
                {ownerMedicineDosageOptions.map((dosageForm) => <option key={dosageForm} value={dosageForm}>{dosageForm}</option>)}
              </select>
            </label>
          </div>
          <div className="o31-edit-field-pair">
            <label>Pack quantity
              <input
                type="number"
                min="1"
                step="1"
                required
                readOnly={form.catalogueProductId !== null}
                value={form.packQuantity}
                onChange={(event) => {
                  const packQuantity = event.target.value
                  setForm({ ...form, packQuantity, pack: packQuantity && form.packUnit ? `${packQuantity} ${form.packUnit}` : '' })
                }}
              />
            </label>
            <label>Pack unit
              <input
                maxLength={50}
                required
                readOnly={form.catalogueProductId !== null}
                value={form.packUnit}
                onChange={(event) => {
                  const packUnit = event.target.value
                  setForm({ ...form, packUnit, pack: form.packQuantity && packUnit ? `${form.packQuantity} ${packUnit}` : '' })
                }}
              />
            </label>
          </div>
          <label>Category
            <select required disabled={form.catalogueProductId !== null} value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>
              {ownerMedicineCategoryOptions.map((category) => <option key={category} value={category}>{category}</option>)}
            </select>
          </label>
          <label>Barcode
            <input maxLength={100} readOnly={form.catalogueProductId !== null} value={form.barcode} onChange={(event) => setForm({ ...form, barcode: event.target.value })} />
          </label>
          <div className="o31-form-section-title">
            <strong>Pharmacy pricing</strong>
            <span>These values are specific to your pharmacy listing.</span>
          </div>
          <div className="o31-edit-field-pair">
            <label>Selling price (₹)
              <input type="number" min="0" max="9999999999.99" step="0.01" required value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} />
            </label>
            <label>MRP (₹)
              <input type="number" min="0" max="9999999999.99" step="0.01" value={form.mrp} onChange={(event) => setForm({ ...form, mrp: event.target.value })} />
            </label>
          </div>
          <section className="o31-edit-toggles" aria-label="Medicine listing options">
            <label>
              <span><strong>Active listing</strong><small>Visible only if the pharmacy is approved and stock is sellable.</small></span>
              <input type="checkbox" checked={listingActive} onChange={(event) => setListingActive(event.target.checked)} />
            </label>
            <label>
              <span><strong>Prescription required</strong><small>Keep dispensing rules accurate; this does not approve any prescription.</small></span>
              <input type="checkbox" disabled={form.catalogueProductId !== null} checked={form.prescriptionRequired} onChange={(event) => setForm({ ...form, prescriptionRequired: event.target.checked })} />
            </label>
          </section>
          <button type="button" className="o31-batch-action" onClick={() => openBatchScreen(editScreenMedicine)}>
            Manage batch stock
          </button>
          <button type="submit" className="o31-save-action" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
        </form>
      </section>
    )
  }

  if (adjustmentScreenActive) {
    const rawMedicineId = searchParams.get('medicineId')
    const parsedMedicineId = rawMedicineId && /^[1-9]\d*$/.test(rawMedicineId) ? Number(rawMedicineId) : null
    return (
      <PharmacyInventoryAdjustmentScreen
        token={token}
        medicines={inventory}
        inventoryLoading={loading}
        inventoryError={error}
        initialMedicineId={parsedMedicineId !== null && Number.isSafeInteger(parsedMedicineId) ? parsedMedicineId : null}
        initialMode={adjustmentScreenMode}
        onCancel={closeInventoryAdjustment}
        onSaved={handleInventoryAuditSaved}
      />
    )
  }

  return (
    <section className="pharmacy-page-content o04-inventory-screen">
      <header className="o04-page-heading">
        <div className="o04-heading-actions">
          {inventoryFilterLabel && <button className="quiet-action" type="button" onClick={() => setInventoryView(null)}>Clear filter</button>}
          <button
            type="button"
            className="o04-primary-action"
            onClick={() => {
              setEditingId(null)
              setSelectedImage(null)
              setStepError('')
              setForm(emptyMedicineForm())
            }}
          >
            <Plus className="icon" /> Quick add medicine
          </button>
          <button
            type="button"
            className="o04-secondary-action"
            aria-expanded={stockToolsOpen}
            onClick={() => setStockToolsOpen((open) => !open)}
          >
            <Settings className="icon" /> Stock tools
          </button>
        </div>
      </header>
      {stockToolsOpen && (
        <section className="o04-stock-tools" aria-label="Stock tools">
          <div className="o04-stock-tools-heading">
            <div>
              <strong>Stock tools</strong>
              <small>{selectedInventoryItem ? selectedInventoryItem.name : 'Select a medicine to use item-specific tools.'}</small>
            </div>
            <button type="button" className="quiet-action" aria-label="Close stock tools" onClick={() => setStockToolsOpen(false)}><X className="icon" /></button>
          </div>
          <div className="o04-stock-tools-actions">
            <button type="button" disabled={!selectedInventoryItem} onClick={() => selectedInventoryItem && openBatchScreen(selectedInventoryItem)}><Package className="icon" /> Batches &amp; expiry</button>
            <button type="button" disabled={!selectedInventoryItem} onClick={() => selectedInventoryItem && void openStockAdjustment(selectedInventoryItem)}><ClipboardList className="icon" /> Stock adjustment</button>
            <button type="button" disabled={!selectedInventoryItem} onClick={() => selectedInventoryItem && openStockReceipt(selectedInventoryItem)}><Plus className="icon" /> Receive stock</button>
            <button type="button" onClick={() => navigate('/dashboard/alerts')}><BadgeAlert className="icon" /> Stock alerts</button>
            <button type="button" onClick={() => setShowStockMovements((visible) => !visible)}><CalendarDays className="icon" /> Recent movement</button>
            {selectedInventoryItem && !selectedInventoryItem.available
              ? <button type="button" onClick={() => void activateMedicine(selectedInventoryItem)}><Check className="icon" /> Reactivate listing</button>
              : <button type="button" className="danger-text-action" disabled={!selectedInventoryItem} onClick={() => selectedInventoryItem && void removeMedicine(selectedInventoryItem)}><Trash2 className="icon" /> Archive listing</button>}
          </div>
        </section>
      )}
      {error && (
        <div className="o04-summary-error" role="alert">
          <p className="owner-form-error">{error}</p>
          <button type="button" className="quiet-action" disabled={loading} onClick={() => void loadInventory()}>
            {loading ? 'Retrying…' : 'Retry'}
          </button>
        </div>
      )}
      {inventoryAuditNotice && <p className="verification-success" role="status">{inventoryAuditNotice}</p>}
      {inventorySummaryError && (
        <div className="o04-summary-error" role="alert">
          <p className="owner-form-error">{inventorySummaryError}</p>
          <button type="button" className="quiet-action" disabled={loading} onClick={() => void loadInventory()}>
            {loading ? 'Retrying…' : 'Retry'}
          </button>
        </div>
      )}
      <div className="o04-inventory-overview" aria-label="Inventory summary">
        <article><span>Total medicines</span><strong>{inventorySummary ? inventorySummary.totalMedicines.toLocaleString('en-IN') : '—'}</strong></article>
        <article><span>Active medicines</span><strong>{inventorySummary ? inventorySummary.activeMedicines.toLocaleString('en-IN') : '—'}</strong></article>
        <article><span>Physical stock</span><strong>{inventorySummary ? inventorySummary.physicalStock.toLocaleString('en-IN') : '—'}</strong></article>
        <article><span>Sellable sale units</span><strong>{inventorySummary ? inventorySummary.sellableUnits.toLocaleString('en-IN') : '—'}</strong><small>One listed pack or container per sale unit.</small></article>
        <article><span>Reserved stock</span><strong>{inventorySummary ? inventorySummary.reservedStock.toLocaleString('en-IN') : '—'}</strong></article>
        <article><span>Low stock</span><strong>{inventorySummary ? inventorySummary.lowStock.toLocaleString('en-IN') : '—'}</strong></article>
        <article><span>Out of stock</span><strong>{inventorySummary ? inventorySummary.outOfStock.toLocaleString('en-IN') : '—'}</strong></article>
        <article>
          <span>Known purchase value</span>
          <strong>{inventorySummary ? formatOwnerCurrency(inventorySummary.inventoryPurchaseValueKnown) : '—'}</strong>
          <small>{inventorySummary?.unitsWithoutKnownPurchaseCost
            ? `${inventorySummary.unitsWithoutKnownPurchaseCost.toLocaleString('en-IN')} sale units have no recorded batch cost; total is incomplete.`
            : 'From recorded batch costs on hand.'}</small>
        </article>
        <article>
          <span>Potential sales value</span>
          <strong>{inventorySummary ? formatOwnerCurrency(inventorySummary.potentialSalesValue) : '—'}</strong>
          <small>Estimate for sellable stock before tax.</small>
        </article>
        <article><span>Medicines expiring in 30 days</span><strong>{inventorySummary ? inventorySummary.expiringMedicines.toLocaleString('en-IN') : '—'}</strong><small>{inventorySummary ? `${inventorySummary.expiringBatches30Days.toLocaleString('en-IN')} batches` : '—'}</small></article>
        <article><span>Expired medicines</span><strong>{inventorySummary ? inventorySummary.expiredMedicines.toLocaleString('en-IN') : '—'}</strong><small>{inventorySummary ? `${inventorySummary.expiredUnits.toLocaleString('en-IN')} expired sale units` : '—'}</small></article>
      </div>
      {form && !editScreenActive && (
        <div className="medicine-editor-backdrop">
          <section className="medicine-editor" role="dialog" aria-modal="true" aria-labelledby="medicine-editor-title">
            <header className="medicine-editor-header">
              <div className="medicine-editor-brand"><span className="medicine-editor-brand-icon"><Pill className="icon" /></span><span>INVENTORY STUDIO</span></div>
              <button type="button" className="medicine-editor-close" aria-label="Close medicine editor" onClick={() => { setForm(null); setSelectedImage(null) }}><X className="icon" /></button>
            </header>
            <form className="medicine-editor-form" onSubmit={saveMedicine}>
              <div className="medicine-editor-step-heading"><span>PRODUCT CATALOG</span><h4>Medicine information</h4></div>
              {stepError && <p className="medicine-editor-error" role="alert">{stepError}</p>}
              <p className="inventory-note">Choose an approved catalogue product or scan a barcode/QR to prefill identity details. Verify brand, ingredient, strength, dosage form, and pack dimensions; pharmacy pricing and stock remain editable.</p>
              {editingId === null && form.catalogueProductId === null && (
                <>
                  <MedicineCataloguePicker
                    token={token}
                    onSelect={(product) => {
                      const identity = medicineIdentityFromCatalogue(product)
                      setSelectedImage(null)
                      setForm((current) => current ? {
                        ...current,
                        catalogueProductId: product.id,
                        ...identity,
                        pack: `${product.packQuantity} ${product.packUnit}`,
                        barcode: product.barcode ?? '',
                        imageUrl: '',
                      } : current)
                    }}
                  />
                  {!form.barcode && (
                    <MedicineBarcodeEntry
                      token={token}
                      onManual={(barcode, identity, catalogueProductId) => {
                        setSelectedImage(null)
                        setForm((current) => current ? {
                          ...current,
                          catalogueProductId: catalogueProductId ?? null,
                          name: identity?.name ?? '',
                          brandName: identity?.brandName ?? '',
                          genericName: identity?.genericName ?? '',
                          composition: identity?.composition ?? '',
                          strength: identity?.strength ?? '',
                          dosageForm: identity?.dosageForm ?? '',
                          packQuantity: identity?.packQuantity ?? '',
                          packUnit: identity?.packUnit ?? '',
                          pack: identity?.packQuantity && identity.packUnit
                            ? `${identity.packQuantity} ${identity.packUnit}`
                            : '',
                          category: identity?.category ?? '',
                          manufacturer: identity?.manufacturer ?? '',
                          barcode: barcode ?? '',
                          imageUrl: '',
                          prescriptionRequired: identity?.prescriptionRequired ?? false,
                        } : current)
                      }}
                    />
                  )}
                </>
              )}
              {form.catalogueProductId !== null && (
                <div className="medicine-catalogue-selected" role="status">
                  <div>
                    <span className="medicine-catalogue-selected-label"><Check className="icon" /> APPROVED CATALOGUE VARIANT</span>
                    <strong>{form.name}</strong>
                    <span>{[form.brandName, form.genericName, form.strength, form.dosageForm].filter(Boolean).join(' · ')}</span>
                    {form.composition && <span>Composition: {form.composition}</span>}
                    <small>{[form.packQuantity && form.packUnit ? `${form.packQuantity} ${form.packUnit}` : '', form.category, form.manufacturer, form.barcode ? `Barcode ${form.barcode}` : '', form.prescriptionRequired ? 'Prescription required' : 'No prescription requirement'].filter(Boolean).join(' · ')}</small>
                  </div>
                  {editingId === null && <button type="button" className="quiet-action" onClick={() => setForm((current) => current ? { ...current, catalogueProductId: null } : current)}>Use manual product instead</button>}
                </div>
              )}
              <div className="medicine-editor-fields">
                {form.catalogueProductId === null && (
                  <>
                    <div className="medicine-editor-section-title medicine-field-wide">
                      <strong>Medicine identity</strong>
                      <span>Enter the product details once, as printed on the pack.</span>
                    </div>
                    <label className="medicine-field-wide">Medicine name<input autoFocus required placeholder="e.g. Paracetamol 500 mg" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
                    <label>Brand<input required placeholder="Brand as printed on pack" value={form.brandName} onChange={(event) => setForm({ ...form, brandName: event.target.value })} /></label>
                    <label>Generic ingredient<input required placeholder="Active ingredient(s)" value={form.genericName} onChange={(event) => setForm({ ...form, genericName: event.target.value })} /></label>
                    <label>Strength<input required placeholder="e.g. 500 mg" value={form.strength} onChange={(event) => setForm({ ...form, strength: event.target.value })} /></label>
                    <label>Dosage form<select required value={form.dosageForm} onChange={(event) => setForm({ ...form, dosageForm: event.target.value })}><option value="">Choose dosage form</option>{ownerMedicineDosageOptions.map((dosageForm) => <option key={dosageForm} value={dosageForm}>{dosageForm}</option>)}</select></label>
                    <label>Pack quantity<input required type="number" min="1" step="1" placeholder="e.g. 10" value={form.packQuantity} onChange={(event) => setForm({ ...form, packQuantity: event.target.value, pack: event.target.value && form.packUnit ? `${event.target.value} ${form.packUnit}` : '' })} /></label>
                    <label>Pack unit<input required placeholder="e.g. tablets, capsules, mL" value={form.packUnit} onChange={(event) => setForm({ ...form, packUnit: event.target.value, pack: form.packQuantity && event.target.value ? `${form.packQuantity} ${event.target.value}` : '' })} /></label>
                    <label>Category<select required value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}><option value="">Choose category</option>{ownerMedicineCategoryOptions.map((category) => <option key={category} value={category}>{category}</option>)}</select></label>
                  </>
                )}
                <div className="medicine-editor-section-title medicine-field-wide">
                  <strong>Pharmacy pricing and stock</strong>
                  <span>Stock and batch quantities count listed sale packs/containers; contents inside each pack are not tracked separately.</span>
                </div>
                <label>MRP (₹)<input type="number" min="0" max="9999999999.99" step="0.01" placeholder="Optional" value={form.mrp} onChange={(event) => setForm({ ...form, mrp: event.target.value })} /></label>
                <label>Sale price (₹)<input required type="number" min="0" max="9999999999.99" step="0.01" placeholder="0.00" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} /></label>
                <label>Purchase cost per sale unit (₹)<input type="number" min="0" max="9999999999.99" step="0.01" placeholder="Optional" value={form.purchasePrice} onChange={(event) => setForm({ ...form, purchasePrice: event.target.value })} /></label>
                <label>Opening stock (sale units)<input required type="number" min="0" max="2147483647" step="1" placeholder="Number of listed packs/containers" value={form.stock} onChange={(event) => setForm({ ...form, stock: event.target.value })} /><small>One sale unit is the full pack/container shown above. Zero marks this medicine as out of stock.</small></label>
                <label>Low-stock alert (sale units)<input required type="number" min="0" max="2147483647" step="1" placeholder="0" value={form.reorderLevel} onChange={(event) => setForm({ ...form, reorderLevel: event.target.value })} /></label>
                <label>Batch number<input required={Number(form.stock) > 0} maxLength={100} pattern={MEDICINE_IDENTIFIER_PATTERN} title="Use letters, numbers, dots, underscores, slashes, or hyphens." placeholder={Number(form.stock) > 0 ? 'Required for opening stock' : 'Optional until stock is received'} value={form.batchNumber} onChange={(event) => setForm({ ...form, batchNumber: event.target.value })} /><small>Use the actual batch/lot number printed on the product.</small></label>
                <label>Manufacturing date<input type="date" value={form.manufacturingDate} onChange={(event) => setForm({ ...form, manufacturingDate: event.target.value })} /></label>
                <label>Expiry date<input required={editingId === null && Number(form.stock) > 0} type="date" value={form.expiry} onChange={(event) => setForm({ ...form, expiry: event.target.value })} /></label>
                <details className="medicine-editor-advanced medicine-field-wide">
                  <summary>Optional product, tax and image details</summary>
                  <div className="medicine-editor-fields">
                    {!form.catalogueProductId && (
                      <>
                        <label className="medicine-field-wide">Composition<input maxLength={500} placeholder="Active ingredients and amounts" value={form.composition} onChange={(event) => setForm({ ...form, composition: event.target.value })} /></label>
                        <label>Barcode<input maxLength={100} pattern={MEDICINE_IDENTIFIER_PATTERN} title="Use letters, numbers, dots, underscores, slashes, or hyphens." placeholder="Optional" value={form.barcode} onChange={(event) => setForm({ ...form, barcode: event.target.value })} /></label>
                        <label>Manufacturer<input placeholder="Optional" value={form.manufacturer} onChange={(event) => setForm({ ...form, manufacturer: event.target.value })} /></label>
                      </>
                    )}
                    <label>SKU<input maxLength={100} pattern={MEDICINE_IDENTIFIER_PATTERN} title="Use letters, numbers, dots, underscores, slashes, or hyphens." placeholder="Optional" value={form.sku} onChange={(event) => setForm({ ...form, sku: event.target.value })} /></label>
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
                  </div>
                </details>
                <label className="medicine-prescription-toggle medicine-field-wide">
                  <input type="checkbox" disabled={form.catalogueProductId !== null} checked={form.prescriptionRequired} onChange={(event) => setForm({ ...form, prescriptionRequired: event.target.checked })} />
                  <span><strong>Prescription required</strong><small>Keep this product’s dispensing requirement accurate.</small></span>
                </label>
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
        <div className={batchScreenActive ? 'medicine-editor-backdrop o06-modal-backdrop' : 'medicine-editor-backdrop'}>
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
                <label>Lot / batch number<input required maxLength={100} pattern={MEDICINE_IDENTIFIER_PATTERN} title="Use letters, numbers, dots, underscores, slashes, or hyphens." value={receiptForm.batchNumber} onChange={(event) => setReceiptForm({ ...receiptForm, batchNumber: event.target.value })} /></label>
                <label>Received sale units<input required type="number" min="1" max="2147483647" step="1" value={receiptForm.quantityReceived} onChange={(event) => setReceiptForm({ ...receiptForm, quantityReceived: event.target.value })} /><small>Count the listed packs/containers; contents are not tracked separately.</small></label>
                <label>Purchase cost per unit (₹)<input required type="number" min="0" max="9999999999.99" step="0.01" value={receiptForm.purchasePrice} onChange={(event) => setReceiptForm({ ...receiptForm, purchasePrice: event.target.value })} /></label>
                <label>Manufacturing date<input type="date" value={receiptForm.manufacturingDate} onChange={(event) => setReceiptForm({ ...receiptForm, manufacturingDate: event.target.value })} /></label>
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
      <div className="o04-search-row">
        <div className="o04-search">
          <Search className="icon" />
          <input type="search" placeholder="Search name, SKU or barcode" value={inventorySearch} onChange={(event) => setInventorySearch(event.target.value)} />
          <button type="button" aria-label="Show category filter" aria-expanded={categoryFilterOpen} onClick={() => setCategoryFilterOpen((open) => !open)}>
            <Settings className="icon" />
          </button>
        </div>
        {categoryFilterOpen && (
          <select aria-label="Filter inventory category" value={inventoryCategory} onChange={(event) => setInventoryCategory(event.target.value)}>
            {inventoryCategories.map((category) => <option key={category}>{category}</option>)}
          </select>
        )}
      </div>
      <nav className="o04-filter-chips" aria-label="Filter medicine inventory">
        {[
          { label: 'All', value: null },
          { label: 'In stock', value: 'in-stock' },
          { label: 'Low stock', value: 'low-stock' },
          { label: 'Out of stock', value: 'out-of-stock' },
          { label: 'Expiring', value: 'expiring' },
          { label: 'Expired', value: 'expired' },
          { label: 'Prescription', value: 'prescription-required' },
          { label: 'Inactive', value: 'inactive' },
        ].map(({ label, value }) => (
          <button
            type="button"
            key={value ?? 'all'}
            className={(inventoryFilter ?? null) === value ? 'active' : ''}
            aria-pressed={(inventoryFilter ?? null) === value}
            onClick={() => setInventoryView(value)}
          >
            {label}
          </button>
        ))}
      </nav>
      <div className="o04-desktop-table">
        <table>
          <thead>
            <tr>
              <th scope="col">Medicine</th>
              <th scope="col">SKU / barcode</th>
              <th scope="col">On hand (sale units)</th>
              <th scope="col">Sellable (sale units)</th>
              <th scope="col">Sale price</th>
              <th scope="col">Expiry</th>
              <th scope="col">Status</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {visibleInventory.map((item) => {
              const sellableQuantity = item.available ? item.availableQuantity : 0
              const status = !item.available ? 'Inactive'
                : sellableQuantity === 0 ? 'Out of stock'
                  : sellableQuantity <= item.reorderLevel ? 'Low stock'
                    : 'Active'
              return (
                <tr key={item.id} className={selectedInventoryItem?.id === item.id ? 'selected' : ''}>
                  <td>
                    <button type="button" className="o04-table-medicine" onClick={() => setSelectedInventoryItemId(item.id)}>
                      <strong>{item.name}</strong>
                      <small>{[item.brandName, item.strength, item.pack].filter(Boolean).join(' · ') || item.category}</small>
                    </button>
                  </td>
                  <td><span>{item.sku || '—'}</span><small>{item.barcode || 'No barcode'}</small></td>
                  <td>{item.stock.toLocaleString('en-IN')}</td>
                  <td>{sellableQuantity.toLocaleString('en-IN')}</td>
                  <td>{formatOwnerCurrency(item.price)}</td>
                  <td>{item.expiry ? formatOwnerDate(item.expiry) : '—'}</td>
                  <td><span className={`o04-status-badge ${status.toLowerCase().replaceAll(' ', '-')}`}>{status}</span></td>
                  <td>
                    <div className="o04-table-actions">
                      <button type="button" onClick={() => startEdit(item)}>Edit</button>
                      <button type="button" onClick={() => openBatchScreen(item)}>Batches</button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {loading && <div className="empty-state-card compact-empty">Loading inventory…</div>}
      {!loading && alertFilterLoading && <div className="empty-state-card compact-empty">Loading filtered inventory…</div>}
      {!loading && !alertFilterLoading && inventory.length === 0 && <div className="empty-state-card compact-empty">No medicines yet. Add your first product to start managing stock.</div>}
      {!loading && !alertFilterLoading && inventory.length > 0 && visibleInventory.length === 0 && <div className="empty-state-card compact-empty">No medicines match this search or filter.</div>}
      <div className="o04-medicine-list">
        {visibleInventory.map((item) => {
          const sellableQuantity = item.available ? item.availableQuantity : 0
          const status = !item.available ? 'Inactive'
            : sellableQuantity === 0 ? 'Out of stock'
              : sellableQuantity <= item.reorderLevel ? 'Low stock'
                : 'Active'
          return (
            <article className={`o04-medicine-card${selectedInventoryItem?.id === item.id ? ' selected' : ''}`} key={item.id}>
              <button
                type="button"
                className={`o04-medicine-row${selectedInventoryItem?.id === item.id ? ' selected' : ''}`}
                aria-pressed={selectedInventoryItem?.id === item.id}
                onClick={() => setSelectedInventoryItemId(item.id)}
              >
                <span className="o04-product-image">
                  {item.imageUrl
                    ? <img src={productImageSource(item.imageUrl)} alt="" />
                    : <Pill className="icon" />}
                </span>
                <span className="o04-product-info">
                  <span className="o04-product-heading">
                    <strong>{item.name}</strong>
                    <b>{formatOwnerCurrency(item.price)}</b>
                  </span>
                  <span className="o04-product-metadata">
                    {item.sku ? `SKU ${item.sku}` : 'SKU not set'} · {sellableQuantity} sellable sale units
                  </span>
                </span>
                <span className={`o04-status-badge ${status.toLowerCase().replace(' ', '-')}`}>{status}</span>
              </button>
              {expandedBatchMedicineId === item.id && (
                <section className="inventory-batch-panel" aria-label={`${item.name} batch history`}>
                  <div className="inventory-batch-heading">
                    <h4>Batch history</h4>
                    <button type="button" className="quiet-action" disabled={!batchRecords[item.id]?.length || batchLoadingMedicineId === item.id} onClick={() => openStockAdjustment(item, 'count')}>Start count session</button>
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
                            <small>{batch.supplierName || 'Supplier not recorded'} · Cost/sale unit {formatOwnerCurrency(batch.purchasePrice)} · Expiry {batch.expiryDate ? formatOwnerDate(batch.expiryDate) : 'Not recorded'}</small>
                          </div>
                          <b>{batch.sellableQuantity} sellable · {batch.quantityRemaining - batch.sellableQuantity} non-sellable</b>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </article>
          )
        })}
      </div>
      {selectedInventoryItem && (
        <footer className="o04-selected-actions">
          <p>Selected medicine <strong>{selectedInventoryItem.name}</strong></p>
          <div>
            <button type="button" className="o04-secondary-action" onClick={() => startEdit(selectedInventoryItem)}><Pencil className="icon" /> Edit medicine</button>
            <button type="button" className="o04-primary-action" onClick={() => void openStockAdjustment(selectedInventoryItem)}><ClipboardList className="icon" /> Stock adjustment</button>
          </div>
        </footer>
      )}
      {showStockMovements && (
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
      )}
      {batchScreenActive && (
        <section className="o06-batches-screen" aria-labelledby="o06-batches-title">
          <header className="o06-batches-header">
            <button type="button" className="o06-back-button" aria-label="Back to medicine inventory" onClick={closeBatchScreen}>
              <ArrowLeft className="icon" />
            </button>
            <div>
              <span>PHARMACY WORKSPACE</span>
              <h2 id="o06-batches-title">Stock batches</h2>
              <p>Batch-level stock and expiry</p>
            </div>
          </header>
          {loading ? (
            <p className="inventory-note" role="status">Loading medicine inventory…</p>
          ) : error ? (
            <p className="owner-form-error" role="alert">{error}</p>
          ) : !batchScreenMedicineId ? (
            <p className="owner-form-error" role="alert">This batch page needs a valid medicine selection.</p>
          ) : !batchScreenMedicine ? (
            <p className="inventory-note" role="status">This medicine was not found in your pharmacy inventory.</p>
          ) : (
            <>
              <article className="o06-product-card">
                <span className="o06-product-image">
                  {batchScreenMedicine.imageUrl
                    ? <img src={productImageSource(batchScreenMedicine.imageUrl)} alt="" />
                    : <Pill className="icon" aria-hidden="true" />}
                </span>
                <span className="o06-product-copy">
                  <strong>{batchScreenMedicine.name}</strong>
                  <small>
                    {batchScreenRecordsLoaded ? `${batchScreenSellableTotal} sellable sale units`
                      : batchScreenHasError ? 'Batch stock unavailable' : 'Loading batch stock…'}
                  </small>
                </span>
                <span className={`o06-active-badge${batchScreenMedicine.available ? '' : ' inactive'}`}>
                  {batchScreenMedicine.available ? 'Active' : 'Inactive'}
                </span>
              </article>
              <div className="o06-batch-heading">
                <h3>Batch stock</h3>
                {batchScreenRecordsLoaded && !batchLoadError && (
                  <span>{batchScreenPhysicalTotal} physical sale units · {batchScreenSellableTotal} sellable sale units</span>
                )}
              </div>
              {(batchLoadingMedicineId === batchScreenMedicine.id || (!batchScreenRecordsLoaded && !batchScreenHasError)) && (
                <p className="inventory-note" role="status">Loading batch records…</p>
              )}
              {batchLoadError?.medicineId === batchScreenMedicine.id && (
                <div className="o06-batch-error" role="alert">
                  <p>{batchLoadError.message}</p>
                  <button type="button" className="o06-secondary-action" onClick={() => void loadBatchRecords(batchScreenMedicine)}>Retry</button>
                </div>
              )}
              {batchScreenRecordsLoaded && batchLoadingMedicineId !== batchScreenMedicine.id && batchLoadError?.medicineId !== batchScreenMedicine.id && (
                batchScreenRecords.length > 0 ? (
                  <div className="o06-batch-list" aria-label={`${batchScreenMedicine.name} physical batches`}>
                    {batchScreenRecords.map((batch) => {
                      const excludedQuantity = Math.max(0, batch.quantityRemaining - batch.sellableQuantity)
                      const status = batch.isExpired ? 'Expired · excluded from sales'
                        : batch.sellableQuantity > 0
                          ? excludedQuantity > 0 ? `${excludedQuantity} blocked` : 'Sellable'
                          : 'No sellable sale units'
                      return (
                        <article className={`o06-batch-row${batch.sellableQuantity === 0 ? ' unavailable' : ''}`} key={batch.id}>
                          <span className="o06-batch-icon"><Package className="icon" aria-hidden="true" /></span>
                          <span className="o06-batch-copy">
                            <strong>Batch {batch.batchNumber}</strong>
                            <small>
                              Expiry: {batch.expiryDate ? new Date(`${batch.expiryDate}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Not recorded'}
                              {' · '}Mfg: {batch.manufacturingDate ? new Date(`${batch.manufacturingDate}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Not recorded'}
                              {' · '}Cost {formatOwnerCurrency(batch.purchasePrice)} per sale unit
                            </small>
                            <small>{status}</small>
                          </span>
                          <span className="o06-batch-quantity">
                            <strong>{batch.quantityRemaining} physical sale units</strong>
                            <small>{batch.sellableQuantity} sellable sale units</small>
                          </span>
                        </article>
                      )
                    })}
                  </div>
                ) : (
                  <p className="o06-no-batches">No physical batches recorded yet. Receive stock to add the first batch.</p>
                )
              )}
              <p className="o06-fefo-note">
                <ShieldCheck className="icon" aria-hidden="true" />
                Eligible inventory is allocated by expiry order. Expired and unsellable quantities are excluded.
              </p>
              {!batchScreenMedicine.available && (
                <p className="inventory-note">Reactivate this listing before receiving stock or adjusting its batches.</p>
              )}
              <footer className="o06-batch-actions">
                <button
                  type="button"
                  className="o06-primary-action"
                  disabled={!batchScreenMedicine.available}
                  onClick={() => openStockReceipt(batchScreenMedicine)}
                >
                  <Plus className="icon" /> Receive stock
                </button>
                <button
                  type="button"
                  className="o06-secondary-action"
                  disabled={!batchScreenMedicine.available || batchScreenRecords.length === 0 || batchLoadingMedicineId === batchScreenMedicine.id}
                  onClick={() => void openStockAdjustment(batchScreenMedicine)}
                >
                  <ClipboardList className="icon" /> Adjust / count
                </button>
              </footer>
            </>
          )}
        </section>
      )}
    </section>
  )
}

function PharmacyInventoryAdjustmentScreen({
  token,
  medicines,
  inventoryLoading,
  inventoryError,
  initialMedicineId,
  initialMode,
  onCancel,
  onSaved,
}: {
  token: string
  medicines: InventoryRecord[]
  inventoryLoading: boolean
  inventoryError: string
  initialMedicineId: number | null
  initialMode: 'adjustment' | 'count'
  onCancel: () => void
  onSaved: (medicineId: number, mode: 'adjustment' | 'count', sessionId: string, authorizer: string) => Promise<void>
}) {
  const [medicineId, setMedicineId] = useState(initialMedicineId)
  const [batches, setBatches] = useState<InventoryBatch[]>([])
  const [batchId, setBatchId] = useState<number | null>(null)
  const [mode, setMode] = useState<'adjustment' | 'count'>(initialMode)
  const [direction, setDirection] = useState<'increase' | 'decrease'>('decrease')
  const [stockCondition, setStockCondition] = useState<'sellable' | 'non_sellable'>('sellable')
  const [quantity, setQuantity] = useState('')
  const [countedQuantity, setCountedQuantity] = useState('')
  const [countedSellableQuantity, setCountedSellableQuantity] = useState('')
  const [reason, setReason] = useState('')
  const [auditNote, setAuditNote] = useState('')
  const [loadingBatches, setLoadingBatches] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const availableMedicines = medicines.filter((medicine) => medicine.available)
  const selectedMedicine = availableMedicines.find((medicine) => medicine.id === medicineId) ?? null
  const selectedBatch = batches.find((batch) => batch.id === batchId) ?? null

  useEffect(() => {
    if (inventoryLoading) return
    const firstAvailableMedicine = medicines.find((medicine) => medicine.available)
    if (!firstAvailableMedicine) return
    if (medicineId === null || !medicines.some((medicine) => medicine.id === medicineId && medicine.available)) {
      setMedicineId(firstAvailableMedicine.id)
    }
  }, [inventoryLoading, medicines, medicineId])

  useEffect(() => {
    if (!selectedMedicine) {
      setBatches([])
      setBatchId(null)
      setError('')
      return
    }

    let cancelled = false
    const loadBatches = async () => {
      setLoadingBatches(true)
      setError('')
      setBatches([])
      setBatchId(null)
      try {
        const response = await ownerApiFetch(`/api/owner/medicines/${selectedMedicine.id}/batches`, token)
        const result = await response.json() as InventoryBatch[] | { error?: string }
        if (!response.ok || !Array.isArray(result)) {
          throw new Error(!Array.isArray(result) && result.error ? result.error : 'Could not load this medicine’s batches.')
        }
        if (!cancelled) {
          setBatches(result)
          setBatchId(result[0]?.id ?? null)
        }
      } catch (requestError) {
        if (!cancelled) setError(requestError instanceof Error ? requestError.message : 'Could not load this medicine’s batches.')
      } finally {
        if (!cancelled) setLoadingBatches(false)
      }
    }
    void loadBatches()
    return () => { cancelled = true }
  }, [selectedMedicine, token])

  useEffect(() => {
    if (!selectedBatch) return
    setCountedQuantity(String(selectedBatch.quantityRemaining))
    setCountedSellableQuantity(String(selectedBatch.sellableQuantity))
    setStockCondition(selectedBatch.isExpired ? 'non_sellable' : 'sellable')
    setQuantity('')
  }, [selectedBatch])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedMedicine || !selectedBatch) {
      setError('Choose a medicine and batch before saving.')
      return
    }
    if (!reason) {
      setError('Choose a reason for this stock change.')
      return
    }
    const note = auditNote.trim()
    if (note.length < 3 || note.length > 900) {
      setError('Add an audit note between 3 and 900 characters.')
      return
    }
    const quantityNumber = Number(quantity)
    const countedNumber = Number(countedQuantity)
    const sellableNumber = Number(countedSellableQuantity)
    if (mode === 'adjustment' && (!Number.isSafeInteger(quantityNumber) || quantityNumber < 1 || quantityNumber > 2147483647)) {
      setError('Adjustment quantity must be a positive whole number.')
      return
    }
    if (mode === 'count' && (
      !Number.isSafeInteger(countedNumber) || countedNumber < 0 || countedNumber > 2147483647 ||
      !Number.isSafeInteger(sellableNumber) || sellableNumber < 0 || sellableNumber > countedNumber
    )) {
      setError('Physical and sellable counted quantities must be valid whole numbers.')
      return
    }
    if (mode === 'count' && selectedBatch.isExpired && sellableNumber > 0) {
      setError('Expired inventory cannot be counted as sellable.')
      return
    }

    setSaving(true)
    setError('')
    try {
      const response = await ownerApiFetch('/api/owner/inventory-audits', token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          reason: `${reason}: ${note}`,
          items: [{
            medicineId: selectedMedicine.id,
            batchId: selectedBatch.id,
            ...(mode === 'adjustment'
              ? { quantity: quantityNumber, direction, stockCondition }
              : { countedQuantity: countedNumber, countedSellableQuantity: sellableNumber }),
          }],
        }),
      })
      const result = await response.json() as { error?: string; sessionId?: string; authorizer?: string }
      if (!response.ok || !result.sessionId) throw new Error(result.error || 'Could not save this inventory audit.')
      await onSaved(selectedMedicine.id, mode, result.sessionId, result.authorizer || 'the signed-in staff member')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not save this inventory audit.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="o25-adjustment-screen" aria-labelledby="o25-adjustment-title">
      <header className="o25-adjustment-header">
        <button type="button" className="o25-back-button" onClick={onCancel} aria-label="Return to inventory">
          <ArrowLeft className="icon" />
        </button>
        <div><span>PHARMACY WORKSPACE</span><h2 id="o25-adjustment-title">Inventory adjustment</h2></div>
      </header>
      {inventoryLoading ? <p className="inventory-note" role="status">Loading pharmacy inventory…</p> : inventoryError ? (
        <p className="owner-form-error" role="alert">{inventoryError}</p>
      ) : availableMedicines.length === 0 ? (
        <p className="inventory-note">No active medicines are available for stock adjustment.</p>
      ) : (
        <form className="o25-adjustment-form" onSubmit={(event) => void submit(event)}>
          <label>Medicine
            <select required value={medicineId ?? ''} onChange={(event) => setMedicineId(Number(event.target.value))}>
              <option value="" disabled>Choose medicine</option>
              {availableMedicines.map((medicine) => <option key={medicine.id} value={medicine.id}>{medicine.name}</option>)}
            </select>
          </label>
          <label>Batch
            <select required value={batchId ?? ''} disabled={loadingBatches || batches.length === 0} onChange={(event) => setBatchId(Number(event.target.value))}>
              <option value="" disabled>{loadingBatches ? 'Loading batches…' : 'Choose batch'}</option>
              {batches.map((batch) => (
                <option key={batch.id} value={batch.id}>
                  {batch.batchNumber}{batch.isExpired ? ' · Expired' : ''} · {batch.sellableQuantity} sellable sale units · {batch.quantityRemaining - batch.sellableQuantity} non-sellable
                </option>
              ))}
            </select>
          </label>
          {loadingBatches && <p className="inventory-note" role="status">Loading batch records…</p>}
          {!loadingBatches && selectedMedicine && batches.length === 0 && !error && (
            <p className="inventory-note">This medicine has no recorded batches. Receive a batch before changing inventory.</p>
          )}
          {selectedBatch && (
            <>
              <div className="o25-mode-tabs" role="tablist" aria-label="Inventory operation">
                <button type="button" role="tab" aria-selected={mode === 'adjustment'} className={mode === 'adjustment' ? 'active' : ''} onClick={() => setMode('adjustment')}>Adjust</button>
                <button type="button" role="tab" aria-selected={mode === 'count'} className={mode === 'count' ? 'active' : ''} onClick={() => setMode('count')}>Stock count</button>
              </div>
              <p className="o25-current-stock">
                System quantity: <strong>{selectedBatch.quantityRemaining} physical sale units</strong> · <strong>{selectedBatch.sellableQuantity} sellable sale units</strong>
                {selectedBatch.isExpired && <span> · Expired; not sellable</span>}
              </p>
              {mode === 'adjustment' ? (
                <>
                  <label>Adjustment quantity
                    <input required type="number" min="1" max="2147483647" step="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} placeholder="Enter sale units" />
                  </label>
                  <label>Direction
                    <select value={direction} onChange={(event) => setDirection(event.target.value as typeof direction)}>
                      <option value="increase">Add quantity</option>
                      <option value="decrease">Remove quantity</option>
                    </select>
                  </label>
                  <label>Stock condition
                    <select value={stockCondition} onChange={(event) => setStockCondition(event.target.value as typeof stockCondition)}>
                      <option value="sellable" disabled={selectedBatch.isExpired}>Sellable</option>
                      <option value="non_sellable">Damaged / expired / blocked</option>
                    </select>
                  </label>
                </>
              ) : (
                <>
                  <label>Counted physical sale units
                    <input required type="number" min="0" max="2147483647" step="1" value={countedQuantity} onChange={(event) => {
                      const value = event.target.value
                      setCountedQuantity(value)
                      const nextPhysical = Number(value)
                      if (Number.isSafeInteger(nextPhysical)) {
                        setCountedSellableQuantity((current) => String(Math.min(Number(current), nextPhysical)))
                      }
                    }} placeholder="Enter counted sale units" />
                  </label>
                  <label>Verified sellable sale units
                    <input required type="number" min="0" max={countedQuantity || '0'} step="1" disabled={selectedBatch.isExpired} value={selectedBatch.isExpired ? '0' : countedSellableQuantity} onChange={(event) => setCountedSellableQuantity(event.target.value)} />
                  </label>
                </>
              )}
              <label>Reason
                <select required value={reason} onChange={(event) => {
                  setReason(event.target.value)
                  if (['Damaged stock', 'Expired stock'].includes(event.target.value)) setStockCondition('non_sellable')
                }}>
                  <option value="" disabled>Select reason</option>
                  <option>Physical count discrepancy</option>
                  <option>Damaged stock</option>
                  <option>Expired stock</option>
                  <option>Stock record correction</option>
                  <option>Other</option>
                </select>
              </label>
              <label>Audit note
                <textarea required minLength={3} maxLength={900} rows={3} value={auditNote} onChange={(event) => setAuditNote(event.target.value)} placeholder="Explain the stock change" />
              </label>
              <p className="o25-audit-warning" role="note">All changes are recorded with the signed-in staff member. Damaged, blocked, and expired sale units remain excluded from sellable stock.</p>
            </>
          )}
          {error && <p className="owner-form-error" role="alert">{error}</p>}
          <footer className="o25-adjustment-actions">
            <button type="button" className="quiet-action" disabled={saving} onClick={onCancel}>Cancel</button>
            <button type="submit" className="accept-action" disabled={saving || loadingBatches || !selectedBatch}>
              {saving ? 'Saving audit…' : mode === 'count' ? 'Save audited count' : 'Save audited adjustment'}
            </button>
          </footer>
        </form>
      )}
    </section>
  )
}

export default App
