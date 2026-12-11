import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

type PharmacyPreference = {
  pharmacyId: number
  pharmacyName: string
  communicationConsent: boolean
  contactMethod: 'phone' | 'email' | null
  posAssociationConsent: boolean
  phoneAvailable: boolean
  emailAvailable: boolean
  updatedAt: string | null
}

type DraftPreference = {
  communicationConsent: boolean
  contactMethod: 'phone' | 'email' | ''
  posAssociationConsent: boolean
}

function isContactMethodAvailable(preference: PharmacyPreference, method: DraftPreference['contactMethod'] | null) {
  if (method === 'phone') return preference.phoneAvailable
  if (method === 'email') return preference.emailAvailable
  return false
}

export function PharmacyCommunicationSettings({ token }: { token: string }) {
  const [preferences, setPreferences] = useState<PharmacyPreference[]>([])
  const [drafts, setDrafts] = useState<Record<number, DraftPreference>>({})
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      setError('')
      try {
        const response = await fetch('/api/me/pharmacy-communications', {
          headers: { Authorization: `Bearer ${token}` },
        })
        const result = await response.json() as { pharmacies?: PharmacyPreference[]; error?: string }
        if (!response.ok) throw new Error(result.error || 'Could not load pharmacy communication preferences.')
        if (!cancelled) {
          const next = result.pharmacies ?? []
          setPreferences(next)
          setDrafts(Object.fromEntries(next.map((preference) => [preference.pharmacyId, {
            communicationConsent: preference.communicationConsent,
            contactMethod: isContactMethodAvailable(preference, preference.contactMethod)
              ? preference.contactMethod ?? ''
              : '',
            posAssociationConsent: preference.posAssociationConsent,
          }])))
        }
      } catch (requestError) {
        if (!cancelled) setError(requestError instanceof Error ? requestError.message : 'Could not load pharmacy communication preferences.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [token])

  const save = async (preference: PharmacyPreference) => {
    const draft = drafts[preference.pharmacyId]
    if (!draft) return
    setSavingId(preference.pharmacyId)
    setError('')
    setMessage('')
    try {
      const response = await fetch(`/api/me/pharmacy-communications/${preference.pharmacyId}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          communicationConsent: draft.communicationConsent,
          contactMethod: draft.communicationConsent ? draft.contactMethod : null,
          posAssociationConsent: draft.posAssociationConsent,
        }),
      })
      const result = await response.json() as PharmacyPreference & { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not save your pharmacy communication preferences.')
      setPreferences((current) => current.map((item) => item.pharmacyId === preference.pharmacyId
        ? { ...item, ...result }
        : item))
      setDrafts((current) => ({
        ...current,
        [preference.pharmacyId]: {
          communicationConsent: result.communicationConsent,
          contactMethod: result.contactMethod ?? '',
          posAssociationConsent: result.posAssociationConsent,
        },
      }))
      setMessage('Your preference was saved. Withdrawing communication consent cancels pending pharmacy follow-ups.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not save your pharmacy communication preferences.')
    } finally {
      setSavingId(null)
    }
  }

  return (
    <section className="profile-edit-card" aria-labelledby="pharmacy-communication-heading">
      <div className="profile-edit-heading">
        <div><h2 id="pharmacy-communication-heading">Pharmacy communication consent</h2>
          <p>These controls apply only to pharmacies where you have completed a purchase. No marketing or automatic messages are sent.</p></div>
      </div>
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      {message && <p className="verification-success" role="status">{message}</p>}
      {loading ? <p className="profile-empty-location" role="status">Loading pharmacy preferences…</p>
        : preferences.length ? preferences.map((preference) => {
          const draft = drafts[preference.pharmacyId]
          if (!draft) return null
          return (
            <article className="c30-preference-card pharmacy-communication-card" key={preference.pharmacyId}>
              <h3>{preference.pharmacyName}</h3>
              <label className="c30-preference-row">
                <span className="c30-preference-copy">
                  <strong>Allow pharmacy follow-ups</strong>
                  <small>Only for follow-ups scheduled by authorized pharmacy staff.</small>
                </span>
                <input type="checkbox" checked={draft.communicationConsent} onChange={(event) => {
                  setError('')
                  setDrafts((current) => ({
                    ...current,
                    [preference.pharmacyId]: { ...draft, communicationConsent: event.target.checked },
                  }))
                }} />
              </label>
              <label>
                Approved contact method
                <select
                  value={draft.communicationConsent ? draft.contactMethod : ''}
                  disabled={!draft.communicationConsent || (!preference.phoneAvailable && !preference.emailAvailable)}
                  onChange={(event) => {
                    setError('')
                    setDrafts((current) => ({
                      ...current,
                      [preference.pharmacyId]: { ...draft, contactMethod: event.target.value as DraftPreference['contactMethod'] },
                    }))
                  }}
                >
                  <option value="">Choose one</option>
                  <option value="phone" disabled={!preference.phoneAvailable}>Phone call</option>
                  <option value="email" disabled={!preference.emailAvailable}>Email</option>
                </select>
              </label>
              {draft.communicationConsent && !preference.phoneAvailable && !preference.emailAvailable
                ? <p className="pharmacy-communication-hint" role="status">Add a phone number or email address to your profile before enabling follow-ups. <Link to="/profile/edit">Update profile</Link>.</p>
                : draft.communicationConsent && preference.contactMethod &&
                  !isContactMethodAvailable(preference, preference.contactMethod)
                  ? <p className="pharmacy-communication-hint" role="status">
                    Your saved {preference.contactMethod === 'phone' ? 'phone' : 'email'} method is unavailable. Choose {preference.emailAvailable ? 'email' : 'phone'}, or <Link to="/profile/edit">update your contact details</Link>.
                  </p>
                  : null}
              <label className="c30-preference-row">
                <span className="c30-preference-copy">
                  <strong>Allow association of future POS purchases</strong>
                  <small>Only explicitly selected by the pharmacy during a sale; walk-in purchases remain anonymous by default.</small>
                </span>
                <input type="checkbox" checked={draft.posAssociationConsent} onChange={(event) => {
                  setError('')
                  setDrafts((current) => ({
                    ...current,
                    [preference.pharmacyId]: { ...draft, posAssociationConsent: event.target.checked },
                  }))
                }} />
              </label>
              <button type="button" className="accept-action" disabled={savingId === preference.pharmacyId ||
                (draft.communicationConsent && !isContactMethodAvailable(preference, draft.contactMethod))}
                onClick={() => void save(preference)}>
                {savingId === preference.pharmacyId ? 'Saving…' : 'Save preferences'}
              </button>
            </article>
          )
        }) : <p className="profile-empty-location">Communication preferences become available after a completed purchase from a pharmacy.</p>}
    </section>
  )
}
