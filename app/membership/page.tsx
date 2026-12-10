'use client'
// app/membership/page.tsx
// Route: /membership — the checkout page for a Kept membership.
//
// PLACEHOLDER PRICES, clearly marked: the $8/month and $50/year figures below
// match the prices already created in the Stripe account (both modes), but
// Jesse has not confirmed final pricing yet. Confirm with him before this
// page is linked from anywhere public. See docs/stripe-billing-model.md.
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

// PLACEHOLDER PRICES — pending Jesse's confirmation (see header comment).
const PLANS: { interval: Interval; label: string; price: string; per: string; note: string }[] = [
  { interval: 'month', label: 'Monthly', price: '$8',  per: 'a month',  note: 'Renews each month. Cancel anytime.' },
  { interval: 'year',  label: 'Yearly',  price: '$50', per: 'a year',   note: 'Two months free against the monthly rate.' },
]

const KEPT_FEATURES = [
  'No daily limit on readings',
  'The Elder remembers you and continues where you left off',
  'Your journal saves itself',
  'Up to 20 Threshold Letters kept',
]

type Status =
  | { kind: 'idle' }
  | { kind: 'starting' }
  | { kind: 'signin' }
  | { kind: 'sent' }
  | { kind: 'member' }
  | { kind: 'resting' }
  | { kind: 'error' }

export default function MembershipPage() {
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const [email, setEmail] = useState('')
  const [sending, setSending] = useState(false)

  const startCheckout = async (interval: Interval) => {
    if (status.kind === 'starting') return
    setStatus({ kind: 'starting' })
    try {
      const res = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tier: 'kept', interval }),
      })
      if (res.status === 401) { setStatus({ kind: 'signin' }); return }
      if (res.status === 404 || res.status === 503) { setStatus({ kind: 'resting' }); return }
      if (res.status === 409) { setStatus({ kind: 'member' }); return }
      if (!res.ok) throw new Error('checkout failed')
      const data = await res.json()
      if (!data?.url) throw new Error('no checkout url')
      window.location.href = data.url
    } catch {
      setStatus({ kind: 'error' })
    }
  }

  const openPortal = async () => {
    try {
      const res = await fetch('/api/stripe/portal', { method: 'POST' })
      if (!res.ok) throw new Error('portal failed')
      const data = await res.json()
      if (!data?.url) throw new Error('no portal url')
      window.location.href = data.url
    } catch {
      setStatus({ kind: 'error' })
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
        body: JSON.stringify({ email: trimmed }),
      })
      if (!res.ok) throw new Error('request failed')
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
        zIndex: 10,
        minHeight: 'var(--vh-full)',
        background: 'transparent',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '60px 20px',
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
          Become Kept
        </h1>
        <p style={{
          fontFamily: "'Gentium Plus',Georgia,serif", fontStyle: 'italic',
          color: C.ash, fontSize: '0.95rem', lineHeight: 1.8, margin: '0 0 8px',
        }}>
          The Elder answers anyone. For the Kept, it remembers.
        </p>
        <p style={{
          fontFamily: "'Gentium Plus',Georgia,serif",
          color: C.smoke, fontSize: '0.62rem', letterSpacing: '0.08em',
          margin: '0 0 28px', opacity: 0.85,
        }}>
          Founding prices shown are placeholders while membership is in testing.
        </p>

        <ul style={{
          listStyle: 'none', padding: 0, margin: '0 0 30px',
          color: C.ash, fontSize: '0.82rem', lineHeight: 2.1,
          fontFamily: "'Gentium Plus',Georgia,serif",
        }}>
          {KEPT_FEATURES.map((f) => <li key={f}>{f}</li>)}
        </ul>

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
              A sign-in link is on its way to your email. Open it, then return here to continue.
            </p>
          ) : (
            <div>
              <p style={{
                fontFamily: "'Gentium Plus',Georgia,serif", fontStyle: 'italic',
                color: C.ash, fontSize: '0.85rem', lineHeight: 1.8, marginBottom: 12,
              }}>
                Sign in first, so your membership finds the right hearth.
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
                    background: 'transparent', border: `1px solid ${C.gold}`, color: C.gold,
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
              You are already Kept.
            </p>
            <button
              onClick={openPortal}
              style={{
                background: 'transparent', border: `1px solid ${C.gold}`, color: C.gold,
                fontFamily: "'Gentium Plus',Georgia,serif", fontSize: '0.6rem',
                letterSpacing: '0.2em', padding: '10px 18px', cursor: 'pointer',
                textTransform: 'uppercase',
              }}
            >
              Manage membership
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 14, justifyContent: 'center', flexWrap: 'wrap' }}>
            {PLANS.map((plan) => (
              <button
                key={plan.interval}
                onClick={() => startCheckout(plan.interval)}
                disabled={status.kind === 'starting'}
                style={{
                  background: 'rgba(255,255,255,0.022)', border: '1px solid rgba(212,168,67,0.3)',
                  color: C.ash, fontFamily: "'Gentium Plus',Georgia,serif",
                  padding: '18px 26px', cursor: status.kind === 'starting' ? 'not-allowed' : 'pointer',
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
