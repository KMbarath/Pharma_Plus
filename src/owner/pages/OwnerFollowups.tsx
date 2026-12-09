import { useEffect, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'

type CustomerChoice = {
  id: number
  fullName: string
  phone: string | null
  email: string
  communicationConsent: boolean
  contactMethod: 'phone' | 'email' | 'in_app' | null
}

type Assignee = { id: number; fullName: string; role: string }

type Followup = {
  id: number
  customerId: number
  customerName: string
  customerPhone: string | null
  customerEmail: string | null
  dependentName: string | null
  reason: string
  contactMethod: string
  scheduledAt: string
  status: 'scheduled' | 'contacted' | 'completed' | 'cancelled'
  dueState: string
  assignedTo: string
}

type AuditEvent = {
  id: number
  action: string
  details: Record<string, unknown>
  createdAt: string
  actorName: string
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
  if (!response.ok) throw new Error(result.error || 'The pharmacy follow-up request failed.')
  return result
}

function localDateTimeInOneHour() {
  const date = new Date(Date.now() + 60 * 60 * 1000)
  date.setMinutes(Math.ceil(date.getMinutes() / 15) * 15, 0, 0)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

function formattedDate(value: string) {
  return new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

export function OwnerFollowups({ token, accountId }: { token: string; accountId: number }) {
  const [searchParams] = useSearchParams()
  const linkedCustomerId = searchParams.get('customerId')
  const [view, setView] = useState<'upcoming' | 'today' | 'overdue' | 'completed' | 'cancelled' | 'all'>('upcoming')
  const [followups, setFollowups] = useState<Followup[]>([])
  const [assignees, setAssignees] = useState<Assignee[]>([])
  const [customers, setCustomers] = useState<CustomerChoice[]>([])
  const [dependents, setDependents] = useState<Array<{ id: number; displayName: string; relationship: string }>>([])
  const [customerQuery, setCustomerQuery] = useState('')
  const [selectedCustomerId, setSelectedCustomerId] = useState(linkedCustomerId ?? '')
  const [selectedDependentId, setSelectedDependentId] = useState('')
  const [reason, setReason] = useState('general_follow_up')
  const [contactMethod, setContactMethod] = useState('')
  const [scheduledAt, setScheduledAt] = useState(localDateTimeInOneHour)
  const [assignedTo, setAssignedTo] = useState(String(accountId))
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [showForm, setShowForm] = useState(Boolean(linkedCustomerId))
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [rescheduleId, setRescheduleId] = useState<number | null>(null)
  const [rescheduleTime, setRescheduleTime] = useState('')
  const [audit, setAudit] = useState<AuditEvent[] | null>(null)
  const [auditFollowupId, setAuditFollowupId] = useState<number | null>(null)
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'

  useEffect(() => {
    let cancelled = false
    const loadLinkedCustomer = async () => {
      if (!linkedCustomerId || !/^[1-9]\d*$/.test(linkedCustomerId)) return
      try {
        const result = await requestJson(`/api/owner/customers/${linkedCustomerId}`, token) as {
          customer: CustomerChoice
        }
        if (!cancelled) {
          setCustomers((current) => [
            result.customer,
            ...current.filter((customer) => customer.id !== result.customer.id),
          ])
          setSelectedCustomerId(String(result.customer.id))
        }
      } catch (requestError) {
        if (!cancelled) setError(requestError instanceof Error ? requestError.message : 'Could not load the selected customer.')
      }
    }
    void loadLinkedCustomer()
    return () => { cancelled = true }
  }, [linkedCustomerId, token])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      setError('')
      try {
        const params = new URLSearchParams({ view, timeZone })
        const [result, assigneeResult] = await Promise.all([
          requestJson(`/api/owner/followups?${params}`, token) as Promise<{ followups: Followup[] }>,
          requestJson('/api/owner/followups/assignees', token) as Promise<{ assignees: Assignee[] }>,
        ])
        if (!cancelled) {
          setFollowups(result.followups)
          setAssignees(assigneeResult.assignees)
          setError('')
        }
      } catch (requestError) {
        if (!cancelled) setError(requestError instanceof Error ? requestError.message : 'Could not load pharmacy follow-ups.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [reloadKey, timeZone, token, view])

  const searchCustomers = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault()
    setError('')
    try {
      const params = new URLSearchParams({ q: customerQuery.trim(), pageSize: '50' })
      const result = await requestJson(`/api/owner/customers?${params}`, token) as { customers: CustomerChoice[] }
      setCustomers(result.customers)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not search eligible customers.')
    }
  }

  const selectedCustomer = customers.find((customer) => String(customer.id) === selectedCustomerId)

  useEffect(() => {
    let cancelled = false
    const loadDependents = async () => {
      if (!selectedCustomerId || !selectedCustomer?.communicationConsent) return
      try {
        const result = await requestJson(`/api/owner/customers/${selectedCustomerId}`, token) as {
          dependents: Array<{ id: number; displayName: string; relationship: string }>
        }
        if (!cancelled) setDependents(result.dependents)
      } catch (requestError) {
        if (!cancelled) setError(requestError instanceof Error ? requestError.message : 'Could not load authorized dependent profiles.')
      }
    }
    void loadDependents()
    return () => { cancelled = true }
  }, [selectedCustomer?.communicationConsent, selectedCustomerId, token])

  const submitFollowup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedCustomer?.communicationConsent || !contactMethod) {
      setError('Select a customer who has opted in and use their approved contact method.')
      return
    }
    setSaving(true)
    setError('')
    setMessage('')
    try {
      await requestJson('/api/owner/followups', token, {
        method: 'POST',
        body: JSON.stringify({
          customerId: selectedCustomer.id,
          ...(selectedDependentId ? { familyProfileId: Number(selectedDependentId) } : {}),
          reason,
          contactMethod,
          scheduledAt: new Date(scheduledAt).toISOString(),
          assignedToUserAccountId: Number(assignedTo),
        }),
      })
      setMessage('Follow-up scheduled. No message was sent; the due list is for staff action.')
      setShowForm(false)
      setSelectedCustomerId('')
      setSelectedDependentId('')
      setReloadKey((value) => value + 1)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not schedule this follow-up.')
    } finally {
      setSaving(false)
    }
  }

  const changeFollowup = async (followupId: number, action: string, newTime?: string) => {
    setError('')
    setMessage('')
    try {
      await requestJson(`/api/owner/followups/${followupId}`, token, {
        method: 'PATCH',
        body: JSON.stringify({
          action,
          ...(newTime ? { scheduledAt: new Date(newTime).toISOString() } : {}),
        }),
      })
      setMessage(`Follow-up ${action === 'contacted' ? 'marked contacted' : action === 'completed' ? 'completed' : action === 'cancelled' ? 'cancelled' : 'rescheduled'}.`)
      setRescheduleId(null)
      setReloadKey((value) => value + 1)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not update this follow-up.')
    }
  }

  const showAudit = async (followupId: number) => {
    setError('')
    try {
      const result = await requestJson(`/api/owner/followups/${followupId}/audit`, token) as { events: AuditEvent[] }
      setAudit(result.events)
      setAuditFollowupId(followupId)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load follow-up history.')
    }
  }

  return (
    <section className="owner-followups">
      <header className="owner-page-heading">
        <div>
          <h1>Patient follow-ups</h1>
          <p>Consent-based staff work queue. No clinical notes, automatic recommendations or external messages are created.</p>
        </div>
        <button type="button" className="owner-button" onClick={() => {
          setShowForm((value) => !value)
          setMessage('')
          if (!customers.length) void searchCustomers()
        }}>{showForm ? 'Close form' : 'Schedule follow-up'}</button>
      </header>

      {error && <p className="owner-state-message error" role="alert">{error}</p>}
      {message && <p className="owner-state-message" role="status">{message}</p>}

      {showForm && (
        <section className="owner-card owner-followup-form">
          <div className="owner-card-heading"><h2>New follow-up</h2></div>
          <p className="owner-state-message">Only customers with active pharmacy communication consent are eligible. Reasons are non-clinical categories.</p>
          <form className="owner-customer-search" onSubmit={(event) => void searchCustomers(event)}>
            <label>Find an eligible customer
              <input value={customerQuery} maxLength={100} onChange={(event) => setCustomerQuery(event.target.value)} placeholder="Name, phone or email" />
            </label>
            <button type="submit" className="owner-button secondary">Search</button>
          </form>
          <form className="owner-followup-form-fields" onSubmit={(event) => void submitFollowup(event)}>
            <label>Customer
            <select required value={selectedCustomerId} onChange={(event) => {
              const nextId = event.target.value
              const customer = customers.find((item) => String(item.id) === nextId)
              setSelectedCustomerId(nextId)
              setDependents([])
              setSelectedDependentId('')
              setContactMethod(customer?.communicationConsent ? customer.contactMethod ?? '' : '')
            }}>
              <option value="">Select a customer</option>
              {customers.map((customer) => (
                <option key={customer.id} value={customer.id} disabled={!customer.communicationConsent}>
                  {customer.fullName} · {customer.communicationConsent ? `opted in via ${customer.contactMethod}` : 'no communication consent'}
                </option>
              ))}
            </select>
            </label>
            {dependents.length > 0 && (
              <label>Authorized dependent (optional)
                <select value={selectedDependentId} onChange={(event) => setSelectedDependentId(event.target.value)}>
                  <option value="">Customer only</option>
                  {dependents.map((dependent) => (
                    <option key={dependent.id} value={dependent.id}>{dependent.displayName} · {dependent.relationship}</option>
                  ))}
                </select>
              </label>
            )}
            <div className="owner-followup-form-grid">
              <label>Reason
                <select value={reason} onChange={(event) => setReason(event.target.value)}>
                  <option value="order_support">Order support</option>
                  <option value="refill_request">Customer-requested refill follow-up</option>
                  <option value="general_follow_up">General follow-up</option>
                  <option value="other">Other non-clinical follow-up</option>
                </select>
              </label>
              <label>Approved contact method
                <select required value={contactMethod} onChange={(event) => setContactMethod(event.target.value)}>
                  <option value="">Select approved method</option>
                  {selectedCustomer?.communicationConsent && selectedCustomer.contactMethod && (
                    <option value={selectedCustomer.contactMethod}>{selectedCustomer.contactMethod}</option>
                  )}
                </select>
              </label>
              <label>Follow-up date and time
                <input type="datetime-local" required value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value)} />
              </label>
              <label>Assign to
                <select required value={assignedTo} onChange={(event) => setAssignedTo(event.target.value)}>
                  {assignees.map((assignee) => (
                    <option key={assignee.id} value={assignee.id}>
                      {assignee.fullName}{assignee.role === 'pharmacy_owner' ? ' · owner' : ' · pharmacist'}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="owner-page-heading-actions">
              <button type="submit" className="owner-button" disabled={saving || !selectedCustomer?.communicationConsent}>
                {saving ? 'Scheduling…' : 'Save follow-up'}
              </button>
              <button type="button" className="owner-button secondary" onClick={() => setShowForm(false)}>Cancel</button>
            </div>
          </form>
        </section>
      )}

      <div className="owner-followup-filters" role="group" aria-label="Follow-up status">
        {(['upcoming', 'today', 'overdue', 'completed', 'cancelled', 'all'] as const).map((value) => (
          <button key={value} type="button" className={view === value ? 'owner-button' : 'owner-button secondary'}
            aria-pressed={view === value} onClick={() => setView(value)}>
            {value === 'all' ? 'All history' : value[0].toUpperCase() + value.slice(1)}
          </button>
        ))}
      </div>

      <section className="owner-card" aria-label={`${view} patient follow-ups`}>
        <div className="owner-card-heading"><h2>{view[0].toUpperCase() + view.slice(1)} follow-ups</h2></div>
        {loading ? <p className="owner-state-message" role="status">Loading follow-ups…</p>
          : followups.length ? (
            <div className="owner-followup-list">
              {followups.map((followup) => (
                <article key={followup.id}>
                  <div className="owner-followup-copy">
                    <strong>{followup.customerName}{followup.dependentName ? ` · ${followup.dependentName}` : ''}</strong>
                    <span>{followup.reason.replaceAll('_', ' ')} · {followup.contactMethod} · {followup.dueState}</span>
                    <span>{formattedDate(followup.scheduledAt)} · Assigned to {followup.assignedTo}</span>
                    {followup.customerPhone && <a href={`tel:${followup.customerPhone}`}>Call {followup.customerPhone}</a>}
                    {followup.customerEmail && <a href={`mailto:${followup.customerEmail}`}>Email {followup.customerEmail}</a>}
                  </div>
                  <div className="owner-followup-actions">
                    {['scheduled', 'contacted'].includes(followup.status) && (
                      <>
                        {followup.status === 'scheduled' && (
                          <button type="button" className="owner-button secondary" onClick={() => void changeFollowup(followup.id, 'contacted')}>Mark contacted</button>
                        )}
                        {followup.status === 'contacted' && (
                          <button type="button" className="owner-button" onClick={() => void changeFollowup(followup.id, 'completed')}>Complete</button>
                        )}
                        <button type="button" className="owner-button secondary" onClick={() => {
                          setRescheduleId(rescheduleId === followup.id ? null : followup.id)
                          setRescheduleTime(localDateTimeInOneHour())
                        }}>Reschedule</button>
                        <button type="button" className="owner-button secondary" onClick={() => void changeFollowup(followup.id, 'cancelled')}>Cancel</button>
                      </>
                    )}
                    <button type="button" className="owner-button secondary" onClick={() => void showAudit(followup.id)}>History</button>
                  </div>
                  {rescheduleId === followup.id && (
                    <form className="owner-followup-reschedule" onSubmit={(event) => {
                      event.preventDefault()
                      void changeFollowup(followup.id, 'reschedule', rescheduleTime)
                    }}>
                      <label>New date and time
                        <input type="datetime-local" required value={rescheduleTime} onChange={(event) => setRescheduleTime(event.target.value)} />
                      </label>
                      <button type="submit" className="owner-button">Save time</button>
                    </form>
                  )}
                </article>
              ))}
            </div>
          ) : <p className="owner-state-message">No follow-ups in this view.</p>}
      </section>

      {audit && (
        <section className="owner-card owner-followup-audit" aria-label={`Follow-up ${auditFollowupId} audit history`}>
          <div className="owner-card-heading">
            <h2>Follow-up history · #{auditFollowupId}</h2>
            <button type="button" className="owner-button secondary" onClick={() => setAudit(null)}>Close history</button>
          </div>
          {audit.map((event) => (
            <p key={event.id}>
              {formattedDate(event.createdAt)} · {event.action.replaceAll('_', ' ')} · {event.actorName}
              {typeof event.details.scheduledAt === 'string' ? ` · ${formattedDate(event.details.scheduledAt)}` : ''}
            </p>
          ))}
        </section>
      )}
    </section>
  )
}
