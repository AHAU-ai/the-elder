'use client';

import { useEffect, useState, type FormEvent } from 'react';
import styles from './PrivateReading.module.css';

const jsonPost = (body: object) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
export const SAMPLE_READING = 'The lantern has not asked the river to stand still. It only lights the next step along its bank. For tonight, one step is enough.';
const DEMO_CODE = '10382461';

export function KeepPrivateReading({ text, receipt, draft, demo = false }: { text: string; receipt?: string; draft?: string; demo?: boolean }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [adult, setAdult] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || !adult) return;
    setBusy(true);
    setMessage('');
    try {
      if (demo) { setCode(DEMO_CODE); return; }
      const response = await fetch('/api/private-reading/request', jsonPost({ email, adult, consent: true, text, receipt, draft }));
      const data = await response.json();
      if (response.ok && typeof data.code === 'string') { setCode(data.code); return; }
      setMessage(data.error === 'expired_reading' ? 'This reading can no longer be kept from this screen.' :
        data.error === 'already_requested' ? 'A link was already requested for this reading. Check the inbox and use the original code.' :
        'The link could not be sent. Check the address or try again later. Your reading is still here.');
    } catch { setMessage('The link could not be sent. Your reading is still here.'); }
    finally { setBusy(false); }
  }
  return <section className={styles.panel} aria-label="Keep your reading" lang="en">
    {code ? <>
      <h2>{demo ? 'Mock email ready' : 'Check your email'}</h2>
      <p>The link works on another device. Bring this one-time code from this screen:</p>
      <p className={styles.code} aria-label="One-time code">{code}</p>
      <p>Nothing is saved to an account until you confirm. The link expires after 24 hours.</p>
      {demo && <p><a href="?step=claim">Open mock email link</a>. No email was sent.</p>}
    </> : !open ? <button onClick={() => setOpen(true)}>Keep your reading</button> : <>
      <h2>Keep your reading</h2>
      <p>One private reading per account, free. Only the reading is kept, not your conversation. It stays until you delete it.</p>
      <p>We hold it encrypted while you confirm. The email link expires after 24 hours, and unclaimed readings are removed in the next cleanup.</p>
      <form onSubmit={submit}>
        <label>Email address <input type="email" autoComplete="email" maxLength={200} value={email} onChange={e => setEmail(e.target.value)} required /></label>
        <label className={styles.check}><input type="checkbox" checked={adult} onChange={e => setAdult(e.target.checked)} required /> I am 18 or older.</label>
        <button disabled={busy}>Send my save link</button> <button type="button" onClick={() => setOpen(false)}>Not now</button>
      </form>
      <p role="status">{message}</p>
    </>}
  </section>;
}

export function ClaimPrivateReading({ demo = false }: { demo?: boolean }) {
  const [token, setToken] = useState('');
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (demo) { setToken('demo'); return; }
    const fragment = window.location.hash.slice(1);
    if (/^[a-f0-9]{64}$/.test(fragment)) {
      setToken(fragment);
      window.history.replaceState(window.history.state, '', window.location.pathname);
    }
  }, [demo]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      if (demo) {
        if (code !== DEMO_CODE) { setMessage('That code does not match.'); return; }
        location.assign('?step=saved'); return;
      }
      const res = await fetch('/api/private-reading/claim', jsonPost({ token, code }));
      const data = await res.json();
      if (res.ok) { location.replace(data.saved ? '/saved-reading' : '/saved-reading?existing=1'); return; }
      setMessage(data.error === 'account_or_expiry' ? 'This link may have expired, or you may be signed into a different account. Sign out of the other account and reopen the original email link.' :
        'This link or code could not be confirmed. Check the code or reopen the original email link.');
    } catch { setMessage('The reading could not be saved. Try again.'); }
    finally { setBusy(false); }
  }
  return <section className={styles.panel} aria-label="Confirm your reading" lang="en">
    <h1>Confirm your reading</h1>
    <p>Enter the one-time code shown on the screen where you asked to keep it. Nothing is saved to an account until you confirm.</p>
    {token ? <form onSubmit={submit}>
      <label>Eight-digit code <input inputMode="numeric" pattern="[0-9]{8}" maxLength={8} value={code} onChange={e => setCode(e.target.value)} required /></label>
      <button disabled={busy}>Confirm and save</button>
    </form> : <p>Open the original link in your email to continue.</p>}
    <p role="status">{message}</p>
  </section>;
}

function SavedReadingSignIn() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState('');
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (status === 'sending') return;
    setStatus('sending');
    try {
      const res = await fetch('/api/auth/request', jsonPost({ email, returnTo: 'saved-reading' }));
      if (!res.ok) throw new Error();
      setStatus('sent');
    } catch { setStatus('error'); }
  }
  return status === 'sent' ? <p>Check your email for a sign-in link.</p> : <form onSubmit={submit}>
    <p>Sign in with the address you used to keep your reading.</p>
    <label>Email address <input type="email" autoComplete="email" maxLength={200} value={email} onChange={e => setEmail(e.target.value)} required /></label>
    <button disabled={status === 'sending'}>Send sign-in link</button>
    {status === 'error' && <p role="status">The sign-in link could not be requested. Try again.</p>}
  </form>;
}

export function SavedPrivateReading({ demo = false }: { demo?: boolean }) {
  const [text, setText] = useState<string | null>(demo ? SAMPLE_READING : null);
  const [status, setStatus] = useState(demo ? 'ready' : 'loading');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (demo) return;
    const ctrl = new AbortController();
    fetch('/api/private-reading', { cache: 'no-store', signal: ctrl.signal }).then(async res => {
      if (res.status === 401) { setStatus('sign-in'); return; }
      if (!res.ok) { setStatus('error'); return; }
      const data = await res.json();
      setText(typeof data.text === 'string' ? data.text : null);
      setStatus('ready');
      if (new URLSearchParams(location.search).get('existing') === '1') setMessage('Your account already had a saved reading. It was not replaced.');
    }).catch(() => { if (!ctrl.signal.aborted) setStatus('error'); });
    return () => ctrl.abort();
  }, [demo]);
  async function remove() {
    if (busy) return;
    setBusy(true);
    try {
      if (!demo && !(await fetch('/api/private-reading', { method: 'DELETE' })).ok) throw new Error();
      setText(null);
      setConfirming(false);
      setMessage('Your saved reading was deleted.');
    } catch { setMessage('The reading was not deleted. Try again.'); }
    finally { setBusy(false); }
  }
  return <section className={styles.panel} aria-label="Saved reading" lang="en">
    <h1>Saved reading</h1>
    {status === 'loading' && <p>Opening your reading…</p>}
    {status === 'sign-in' && <SavedReadingSignIn />}
    {status === 'error' && <p>The saved-reading page is unavailable. Try again later.</p>}
    {status === 'ready' && !text && <p>There is no reading saved to this account.</p>}
    {text && <>
      <p className={styles.reading}>{text}</p>
      {confirming ? <><p>Delete this saved reading?</p><button onClick={remove} disabled={busy}>Yes, delete reading</button> <button onClick={() => setConfirming(false)} disabled={busy}>Cancel</button></> :
        <button onClick={() => setConfirming(true)}>Delete saved reading</button>}
    </>}
    <p role="status">{message}</p>
    {demo && <a href="?">Restart demo</a>}
  </section>;
}
