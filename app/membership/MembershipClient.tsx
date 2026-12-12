'use client'
// app/membership/page.tsx
// Route: /membership — the checkout page for Seeker and Adept memberships.
//
// Prices (set by Jesse, Dec 9 2026): Seeker $10/month; Adept $120/year. The
// STRIPE_PRICE_KEPT_* env vars must point at Stripe prices of exactly these
// amounts (the $8/$50 prices already in the account are superseded).
// The internal tier id stays 'kept'; the names distinguish billing intervals, not entitlements.
//
// Council is deliberately not shown: COUNCIL_PURCHASABLE stays off and the
// Council pairing feature does not exist yet (docs/stripe-billing-model.md,
// "Do not sell Council yet").
//
// The page sells nothing while STRIPE_CHECKOUT_ENABLED is off: the checkout
// route answers 404 and the page shows the resting state below. Access is
// granted only by the Stripe webhook after a paid invoice, never by this
// page or the redirect back from Checkout.
//
// i18n note: strings are English-only in this first pass (no t() keys), so no
// locale files change. Translation can follow once the copy is settled.

import { useState } from 'react'

const C = {
  gold:  '#d4a843',
  ash:   '#c4b89a',
  smoke: '#a8916f',
}

type Interval = 'month' | 'year'

const PLANS: { interval: Interval; label: string; price: string; per: string; note: string }[] = [
  { interval: 'month', label: 'Seeker', price: '$10 USD', per: 'a month',  note: 'Renews each month. Cancel anytime.' },
  { interval: 'year',  label: 'Adept',  price: '$120 USD', per: 'a year',  note: 'Billed once a year. Cancel anytime.' },
]

const KEPT_FEATURES = [
  'No daily limit on readings',
  'Reading history for completed member readings',
  'A journal for member readings',
  'Up to 20 Threshold Letters kept',
]

type Status =
  | { kind: 'idle' }
  | { kind: 'starting' }
  | { kind: 'signin' }
  | { kind: 'sent' }
  | { kind: 'member' }
  | { kind: 'checkoutPending' }
  | { kind: 'resting' }
  | { kind: 'error' }

export default function MembershipClient({ checkoutEnabled, expiredLink }: { checkoutEnabled: boolean; expiredLink: boolean }) {
  const [status, setStatus] = useState<Status>(expiredLink ? { kind: 'signin' } : { kind: 'idle' })
  const [email, setEmail] = useState('')
  const [sending, setSending] = useState(false)
  const [portalPending, setPortalPending] = useState(false)
  const [portalNotice, setPortalNotice] = useState('')
  const [managing, setManaging] = useState(false)

  const startCheckout = async (interval: Interval) => {
    if (!checkoutEnabled || status.kind === 'starting') return
    setStatus({ kind: 'starting' })
    try {
      const res = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tier: 'kept', interval }),
      })
      if (res.status === 401) { setStatus({ kind: 'signin' }); return }
      if (res.status === 404 || res.status === 503) { setStatus({ kind: 'resting' }); return }
      if (res.status === 409) {
        const conflict = await res.json();
        setStatus({ kind: conflict.code === 'checkout_in_progress' ? 'checkoutPending' : 'member' }); return;
      }
      if (!res.ok) throw new Error('checkout failed')
      const data = await res.json()
      if (!data?.url) throw new Error('no checkout url')
      window.location.href = data.url
    } catch {
      setStatus({ kind: 'error' })
    }
  }

  const openPortal = async () => {
    if (portalPending) return
    setManaging(true)
    setPortalPending(true)
    setPortalNotice('')
    try {
      const res = await fetch('/api/stripe/portal', { method: 'POST' })
      if (res.status === 401) { setStatus({ kind: 'signin' }); return }
      if (res.status === 404) {
        setPortalNotice('No membership was found for this account. Use the email you subscribed with.')
        return
      }
      if (!res.ok) throw new Error('portal failed')
      const data = await res.json()
      if (!data?.url) throw new Error('no portal url')
      window.location.href = data.url
    } catch {
      setPortalNotice('The billing portal is unavailable right now. Please try again later.')
    } finally {
      setPortalPending(false)
    }
  }

  const requestSignIn = async () => {
    const trimmed = email.trim()
    if (!trimmed || sending) return
    setSending(true)
    try {
      const res = await fetch('/api/auth/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmed, next: 'membership' }),
      })
      if (!res.ok || (await res.json()).ok !== true) throw new Error('request failed')
      setStatus({ kind: 'sent' })
    } catch {
      setStatus({ kind: 'error' })
    } finally {
      setSending(false)
    }
  }

  return (
    <main
      style={{
        // Above the root layout's fixed ground/fire layers, as app/about does.
        position: 'relative',
        zIndex: 10000,
        minHeight: 'var(--vh-full)',
        background: 'radial-gradient(ellipse at 50% 28%, #25160e, #0c0908 68%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '110px 20px 60px',
      }}
    >
      <div style={{ maxWidth: 560, width: '100%', textAlign: 'center' }}>
        <div style={{
          fontSize: '0.6rem', letterSpacing: '0.28em', textTransform: 'uppercase',
          color: C.smoke, marginBottom: 18, opacity: 0.8,
        }}>
          Membership
        </div>
        <h1 style={{
          fontFamily: "'Gentium Plus',Georgia,serif", fontWeight: 400,
          fontSize: '1.7rem', color: C.gold, margin: '0 0 14px', lineHeight: 1.3,
        }}>
          Find your way back
        </h1>
        <p style={{
          fontFamily: "'Gentium Plus',Georgia,serif", fontStyle: 'italic',
          color: C.ash, fontSize: '0.95rem', lineHeight: 1.8, margin: '0 0 8px',
        }}>
          Seeker and Adept offer the same membership on different billing schedules.
        </p>
        <p style={{
          fontFamily: "'Gentium Plus',Georgia,serif",
          color: C.smoke, fontSize: '0.62rem', letterSpacing: '0.08em',
          margin: '0 0 28px', opacity: 0.85,
        }}>
          {checkoutEnabled ? 'Prices shown in USD.' : 'Membership is not open for purchase here yet.'}
        </p>

        <ul style={{
          listStyle: 'none', padding: 0, margin: '0 0 30px',
          color: C.ash, fontSize: '0.82rem', lineHeight: 2.1,
          fontFamily: "'Gentium Plus',Georgia,serif",
        }}>
          {KEPT_FEATURES.map((f) => <li key={f}>{f}</li>)}
        </ul>

        <section aria-label="Existing memberships" style={{ margin: '0 0 28px', color: C.ash }}>
          <button type="button" onClick={openPortal} disabled={portalPending} style={{
            background: 'transparent', border: `1px solid ${C.gold}`, color: C.gold,
            padding: '9px 16px', borderRadius: 4, cursor: portalPending ? 'wait' : 'pointer',
          }}>
            {portalPending ? 'Opening billing portal…' : 'Manage or cancel membership'}
          </button>
          {portalNotice && <p role="status">{portalNotice}</p>}
        </section>

        {status.kind === 'resting' ? (
          <p style={{
            fontFamily: "'Gentium Plus',Georgia,serif", fontStyle: 'italic',
            color: C.ash, fontSize: '0.85rem', lineHeight: 1.8,
          }}>
            Membership is not open yet. The fire is being readied — return soon.
          </p>
        ) : status.kind === 'signin' || status.kind === 'sent' ? (
          status.kind === 'sent' ? (
            <p style={{
              fontFamily: "'Gentium Plus',Georgia,serif", fontStyle: 'italic',
              color: C.ash, fontSize: '0.85rem', lineHeight: 1.8,
            }}>
              Check your email for your sign-in link. It will bring you back here to continue.
            </p>
          ) : (
            <div>
              <p style={{
                fontFamily: "'Gentium Plus',Georgia,serif", fontStyle: 'italic',
                color: C.ash, fontSize: '0.85rem', lineHeight: 1.8, marginBottom: 12,
              }}>
                {expiredLink ? 'This sign-in link could not be used. Request a new one below.' : managing ? 'Sign in with the email you used to subscribe. Then choose Manage or cancel membership again.' : 'Sign in before choosing a membership.'}
              </p>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') requestSignIn() }}
                  placeholder="your@email.com"
                  disabled={sending}
                  style={{
                    background: 'rgba(255,255,255,0.022)', border: '1px solid rgba(212,168,67,0.18)',
                    color: C.ash, fontFamily: "'Gentium Plus',Georgia,serif", fontStyle: 'italic',
                    fontSize: '0.9rem', padding: '9px 14px', outline: 'none', width: 220,
                  }}
                />
                <button
                  onClick={requestSignIn}
                  disabled={sending}
                  style={{
                    background: 'radial-gradient(ellipse at 50% 28%, #25160e, #0c0908 68%)', border: `1px solid ${C.gold}`, color: C.gold,
                    fontFamily: "'Gentium Plus',Georgia,serif", fontSize: '0.6rem',
                    letterSpacing: '0.2em', padding: '9px 16px',
                    cursor: sending ? 'not-allowed' : 'pointer',
                    textTransform: 'uppercase', opacity: sending ? 0.5 : 1,
                  }}
                >
                  {sending ? '…' : 'Send sign-in link'}
                </button>
              </div>
            </div>
          )
        ) : status.kind === 'member' ? (
          <div>
            <p style={{
              fontFamily: "'Gentium Plus',Georgia,serif", fontStyle: 'italic',
              color: C.ash, fontSize: '0.85rem', lineHeight: 1.8, marginBottom: 14,
            }}>
              You already have a membership.
            </p>

          </div>
        ) : (
          <div style={{ display: 'flex', gap: 14, justifyContent: 'center', flexWrap: 'wrap' }}>
            {PLANS.map((plan) => (
              <button
                key={plan.interval}
                onClick={() => startCheckout(plan.interval)}
                disabled={!checkoutEnabled || status.kind === 'starting'}
                style={{
                  background: 'rgba(255,255,255,0.022)', border: '1px solid rgba(212,168,67,0.3)',
                  color: C.ash, fontFamily: "'Gentium Plus',Georgia,serif",
                  padding: '18px 26px', cursor: !checkoutEnabled || status.kind === 'starting' ? 'default' : 'pointer',
                  minWidth: 170, opacity: status.kind === 'starting' ? 0.5 : 1,
                }}
              >
                <span style={{
                  display: 'block', fontSize: '0.56rem', letterSpacing: '0.24em',
                  textTransform: 'uppercase', color: C.smoke, marginBottom: 8,
                }}>
                  {plan.label}
                </span>
                <span style={{ display: 'block', fontSize: '1.4rem', color: C.gold, marginBottom: 4 }}>
                  {plan.price}
                </span>
                <span style={{ display: 'block', fontSize: '0.72rem', fontStyle: 'italic', marginBottom: 8 }}>
                  {plan.per}
                </span>
                <span style={{ display: 'block', fontSize: '0.6rem', color: C.smoke, lineHeight: 1.5 }}>
                  {plan.note}
                </span>
              </button>
            ))}
          </div>
        )}

        {status.kind === 'checkoutPending' && <p role="status">A checkout is already open. Choose the same plan to return to it, or wait for it to expire before switching plans.</p>}
        {status.kind === 'error' && (
          <p style={{ color: '#b04a4a', fontSize: '0.72rem', fontStyle: 'italic', marginTop: 16 }}>
            Something interrupted the fire. Please try again.
          </p>
        )}

        <div style={{ marginTop: 34 }}>
          <a
            href="/"
            style={{
              fontSize: '0.58rem', letterSpacing: '0.18em', textTransform: 'uppercase',
              color: C.smoke, textDecoration: 'none',
              borderBottom: '1px solid rgba(168,145,111,0.3)', paddingBottom: 2,
            }}
          >
            Return to the fire
          </a>
        </div>
      </div>
    </main>
  )
}
