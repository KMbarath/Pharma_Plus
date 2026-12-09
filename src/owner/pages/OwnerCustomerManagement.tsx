import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'

type CustomerSummary = {
  id: number
  fullName: string
  phone: string | null
  email: string
  purchaseCount: number
  firstPurchaseAt: string
  lastPurchaseAt: string
  purchaseTotal: number
  isRepeatCustomer: boolean
  communicationConsent: boolean
  contactMethod: 'phone' | 'email' | 'in_app' | null
  posAssociationConsent: boolean
}

type CustomerDetail = {
  customer: CustomerSummary
  orders: Array<{
    id: number
    orderNumber: string
    channel: 'ONLINE' | 'POS'
    status: string
    paymentStatus: string
    total: number
    createdAt: string
    invoiceNumber: string | null
    invoiceId: number | null
  }>
  invoices: Array<{
    id: number
    invoiceNumber: string
    orderNumber: string
    channel: 'ONLINE' | 'POS'
    total: number
    currency: string
    issuedAt: string
  }>
  followups: Array<{
    id: number
    reason: string
    contactMethod: string
    scheduledAt: string
    status: string
  }>
  dependents: Array<{
    id: number
    displayName: string
    relationship: string
    memberType: string
  }>
}

async function requestJson(path: string, token: string, init?: RequestInit) {
  const headers = new Headers(init?.headers)
  headers.set('Authorization', `Bearer ${token}`)
  if (init?.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  const response = await fetch(path, {
    ...init,
    headers,
  })
  const result = await response.json() as { error?: string }
  if (!response.ok) throw new Error(result.error || 'The pharmacy customer request failed.')
  return result
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium' })
}

function formatCurrency(value: number, currency = 'INR') {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency }).format(value)
}

export function OwnerCustomerManagement({ token }: { token: string }) {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [searchInput, setSearchInput] = useState('')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'all' | 'new' | 'repeat'>('all')
  const [customers, setCustomers] = useState<CustomerSummary[]>([])
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [detail, setDetail] = useState<CustomerDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  useEffect(() => {
    let cancelled = false
    const loadCustomers = async () => {
      setLoading(true)
      setError('')
      try {
        const params = new URLSearchParams({
          q: query,
          filter,
          page: String(page),
          pageSize: '20',
        })
        const result = await requestJson(`/api/owner/customers?${params}`, token) as {
          customers: CustomerSummary[]
          totalPages: number
        }
        if (!cancelled) {
          setCustomers(result.customers)
          setTotalPages(Math.max(1, result.totalPages))
        }
      } catch (requestError) {
        if (!cancelled) setError(requestError instanceof Error ? requestError.message : 'Could not load pharmacy customers.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void loadCustomers()
    return () => { cancelled = true }
  }, [filter, page, query, reloadKey, token])

  const openCustomer = useCallback(async (customerId: number) => {
    try {
      const result = await requestJson(`/api/owner/customers/${customerId}`, token) as CustomerDetail
      setDetail(result)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load this customer profile.')
    } finally {
      setDetailLoading(false)
    }
  }, [token])

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPage(1)
    setQuery(searchInput.trim())
  }

  const selectedCustomerId = Number(searchParams.get('customerId'))
  useEffect(() => {
    if (!Number.isSafeInteger(selectedCustomerId) || selectedCustomerId < 1) return
    const timer = window.setTimeout(() => { void openCustomer(selectedCustomerId) }, 0)
    return () => window.clearTimeout(timer)
  }, [openCustomer, selectedCustomerId])

  return (
    <section className="owner-customer-management">
      <header className="owner-page-heading">
        <div>
          <h1>Customers</h1>
          <p>Pharmacy-specific purchases, invoices and customer-approved contact preferences.</p>
        </div>
      </header>

      {error && <p className="owner-state-message error" role="alert">{error}</p>}

      {detail ? (
        <div className="owner-customer-detail">
          <div className="owner-page-heading">
            <div>
              <button type="button" className="owner-button secondary" onClick={() => {
                setDetail(null)
                setSearchParams({})
              }}>Back to customers</button>
              <h1>{detail.customer.fullName}</h1>
              <p>Customer profile · pharmacy-scoped records only</p>
            </div>
            {detail.customer.communicationConsent && (
              <button
                type="button"
                className="owner-button"
                onClick={() => navigate(`/dashboard/followups?customerId=${detail.customer.id}`)}
              >
                Schedule follow-up
              </button>
            )}
          </div>

          <section className="owner-card owner-customer-summary" aria-label="Customer summary">
            <dl>
              <div><dt>Phone</dt><dd>{detail.customer.phone || 'Not provided'}</dd></div>
              <div><dt>Email</dt><dd>{detail.customer.email}</dd></div>
              <div><dt>Completed purchases</dt><dd>{detail.customer.purchaseCount}</dd></div>
              <div><dt>Purchase total</dt><dd>{formatCurrency(detail.customer.purchaseTotal)}</dd></div>
              <div><dt>First purchase</dt><dd>{formatDate(detail.customer.firstPurchaseAt)}</dd></div>
              <div><dt>Most recent purchase</dt><dd>{formatDate(detail.customer.lastPurchaseAt)}</dd></div>
              <div><dt>Customer type</dt><dd>{detail.customer.isRepeatCustomer ? 'Repeat customer' : 'First-time customer'}</dd></div>
              <div><dt>Communication consent</dt><dd>{detail.customer.communicationConsent
                ? `Opted in · ${detail.customer.contactMethod}`
                : 'Not opted in'}</dd></div>
              <div><dt>POS association</dt><dd>{detail.customer.posAssociationConsent ? 'Authorized' : 'Not authorized'}</dd></div>
            </dl>
          </section>

          <section className="owner-card">
            <div className="owner-card-heading"><h2>Order history</h2></div>
            <p className="owner-state-message">Medicine line items and unrelated health information are not shown in this directory.</p>
            {detail.orders.length ? (
              <div className="owner-customer-record-list">
                {detail.orders.map((order) => (
                  <article key={order.id}>
                    <strong>{order.orderNumber} · {order.channel === 'POS' ? 'Point of sale' : 'Online order'}</strong>
                    <span>{formatDate(order.createdAt)} · {order.status} · payment {order.paymentStatus}</span>
                    <span>{formatCurrency(order.total)}</span>
                  </article>
                ))}
              </div>
            ) : <p className="owner-state-message">No orders are available.</p>}
          </section>

          <section className="owner-card">
            <div className="owner-card-heading"><h2>Invoices</h2></div>
            {detail.invoices.length ? (
              <div className="owner-customer-record-list">
                {detail.invoices.map((invoice) => (
                  <article key={invoice.id}>
                    <strong>{invoice.invoiceNumber} · {invoice.orderNumber}</strong>
                    <span>{invoice.channel === 'POS' ? 'Point of sale' : 'Online order'} · {formatDate(invoice.issuedAt)}</span>
                    <span>{formatCurrency(invoice.total, invoice.currency)}</span>
                  </article>
                ))}
              </div>
            ) : <p className="owner-state-message">No invoices are available.</p>}
          </section>

          <section className="owner-card">
            <div className="owner-card-heading"><h2>Follow-up history</h2></div>
            {detail.followups.length ? (
              <div className="owner-customer-record-list">
                {detail.followups.map((followup) => (
                  <article key={followup.id}>
                    <strong>{followup.reason.replaceAll('_', ' ')}</strong>
                    <span>{formatDate(followup.scheduledAt)} · {followup.contactMethod} · {followup.status}</span>
                  </article>
                ))}
              </div>
            ) : <p className="owner-state-message">No pharmacy follow-ups have been scheduled.</p>}
          </section>
          {detail.dependents.length > 0 && (
            <section className="owner-card">
              <div className="owner-card-heading"><h2>Authorized dependent profiles</h2></div>
              <p className="owner-state-message">Names are shown only for currently authorized profiles; no clinical details are stored.</p>
              {detail.dependents.map((dependent) => (
                <p key={dependent.id}>{dependent.displayName} · {dependent.relationship}</p>
              ))}
            </section>
          )}
        </div>
      ) : (
        <>
          <form className="owner-customer-toolbar" onSubmit={submitSearch}>
            <label>
              Search customers
              <input
                type="search"
                maxLength={100}
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Name, phone or email"
              />
            </label>
            <label>
              Customer filter
              <select value={filter} onChange={(event) => {
                setFilter(event.target.value as typeof filter)
                setPage(1)
              }}>
                <option value="all">All customers</option>
                <option value="new">First purchase</option>
                <option value="repeat">Repeat customers</option>
              </select>
            </label>
            <button type="submit" className="owner-button">Search</button>
            <button type="button" className="owner-button secondary" onClick={() => setReloadKey((value) => value + 1)}>Refresh</button>
          </form>

          <section className="owner-card" aria-label="Pharmacy customer directory">
            <div className="owner-card-heading"><h2>Customer directory</h2></div>
            {loading ? <p className="owner-state-message" role="status">Loading customers…</p>
              : customers.length ? (
                <>
                  <div className="owner-customer-list">
                    {customers.map((customer) => (
                      <button key={customer.id} type="button" onClick={() => {
                        setDetail(null)
                        setDetailLoading(true)
                        setError('')
                        setSearchParams({ customerId: String(customer.id) })
                        void openCustomer(customer.id)
                      }}>
                        <span><strong>{customer.fullName}</strong><small>{customer.phone || customer.email}</small></span>
                        <span><strong>{customer.purchaseCount} purchase{customer.purchaseCount === 1 ? '' : 's'}</strong>
                          <small>{formatCurrency(customer.purchaseTotal)} · {formatDate(customer.lastPurchaseAt)}</small></span>
                        <span className="owner-customer-consent">{customer.communicationConsent ? 'Consented' : 'No communication consent'}</span>
                      </button>
                    ))}
                  </div>
                  <div className="owner-customer-pagination">
                    <button className="owner-button secondary" type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button>
                    <span>Page {page} of {totalPages}</span>
                    <button className="owner-button secondary" type="button" disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)}>Next</button>
                  </div>
                </>
              ) : <p className="owner-state-message">No completed pharmacy purchases match this search.</p>}
          </section>
        </>
      )}
      {detailLoading && <p className="owner-state-message" role="status">Loading customer profile…</p>}
    </section>
  )
}
