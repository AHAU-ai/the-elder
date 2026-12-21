'use client';

import { useRef, useState } from 'react';
import styles from './ReadingInvitationNotice.module.css';

export default function ReadingInvitationNotice({ onConfirmed }: { onConfirmed: (expiry: number) => void }) {
  const lock = useRef(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function confirm() {
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    setFailed(false);
    try {
      const response = await fetch('/api/age-check', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        cache: 'no-store', body: JSON.stringify({ adult: true }), signal: AbortSignal.timeout(6000),
      });
      if (!response.ok) throw new Error('Confirmation unavailable');
      // Verify the browser kept the cookie before revealing the prompt.
      const status = await fetch('/api/age-check', { cache: 'no-store', signal: AbortSignal.timeout(6000) });
      const { expiresAt } = await status.json();
      if (!status.ok || !Number.isSafeInteger(expiresAt) || expiresAt <= Date.now()) throw new Error('Confirmation not saved');
      onConfirmed(expiresAt);
    } catch { setFailed(true); }
    finally { lock.current = false; setPending(false); }
  }

  return <div className={styles.note} lang="en" data-reading-invitation-notice>
    <div className={styles.line}>
      <span>The Elder&apos;s readings are for adults 18 and older.</span>
      <button type="button" onClick={() => void confirm()} disabled={pending}>
        {pending ? 'Confirming…' : 'I’m 18 or older'}
      </button>
    </div>
    <p>AI readings use Anthropic to process what you share. Avoid private details. <span className={styles.links}><a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></span></p>
    <p className={styles.detail}>This browser remembers your confirmation for up to 24 hours.</p>
    {failed && <p role="alert">The confirmation could not be saved. Check that cookies are enabled and try again.</p>}
    <noscript><p>JavaScript and first-party cookies are needed to continue to a reading.</p></noscript>
  </div>;
}
