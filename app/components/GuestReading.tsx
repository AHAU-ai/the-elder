'use client';

import { useEffect, useRef, useState } from 'react';
import CrisisHelpLink from './CrisisHelpLink';
import ReadingInvitationNotice from './ReadingInvitationNotice';
import styles from './GuestReading.module.css';
import type { GuestState } from '../../lib/guestPreview';

type Mode = GuestState | 'preview' | 'support' | 'crisis';

export default function GuestReading({ initial, lineage, languageName, onReturn, readingConfirmed = false, checkingReadingAccess = false, onReadingConfirmed }: {
  initial: GuestState; lineage?: string; languageName?: string; onReturn?: () => void;
  readingConfirmed?: boolean; checkingReadingAccess?: boolean; onReadingConfirmed?: (expiresAt: number) => void;
}) {
  const [mode, setMode] = useState<Mode>(initial);
  const [offering, setOffering] = useState('');
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const lock = useRef(false);
  const focus = useRef<HTMLHeadingElement>(null);
  const initialRender = useRef(true);
  useEffect(() => {
    if (initialRender.current) { initialRender.current = false; return; }
    focus.current?.focus({ preventScroll: true });
  }, [mode]);

  async function consult() {
    if (lock.current || !readingConfirmed || !lineage || !offering.trim()) return;
    lock.current = true;
    setLoading(true);
    try {
      const res = await fetch('/api/divine', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lineageKey: lineage, languageName, messages: [{ role: 'user', content: offering.trim() }] }),
      });
      const result = await res.json();
      if (result.ceilingCategory === 'welfare_crisis') {
        setText(result.text);
        setMode('crisis');
      } else if (res.ok && result.guestState === 'preview' && typeof result.text === 'string') {
        setText(result.text);
        setMode('preview');
      } else if (['used', 'in_progress', 'support'].includes(result.guestState)) {
        setMode(result.guestState);
      } else {
        setMode('unavailable');
      }
      setOffering('');
    } catch {
      setMode('unavailable');
    } finally {
      lock.current = false;
      setLoading(false);
    }
  }

  const invitation = mode === 'preview' || mode === 'used';
  return <main className={styles.surface} aria-labelledby="guest-title" lang="en">
    <div className={styles.frame}>
      <p className={styles.wordmark}>THE ELDER</p>
      <div className={styles.ember} aria-hidden="true" />
      <h1 id="guest-title" ref={focus} tabIndex={-1} className={styles.title}>{
        mode === 'available' ? 'One opening at the fire' : mode === 'preview' ? 'The opening of your reading' :
        mode === 'used' ? 'A thread to return to' : mode === 'crisis' || mode === 'support' ? 'Setting the reading down' :
        mode === 'in_progress' ? 'An opening is underway' : 'The fire is quiet for now'
      }</h1>
      {mode === 'available' && <form className={styles.form} onSubmit={e => { e.preventDefault(); void consult(); }}>
        <p>One opening passage is offered as a guest. It stays on this screen and isn't saved to a reading history.</p>
        <p className={styles.notice}>The Elder is an AI myth guide, not a source of medical advice or emergency support.</p>
        {readingConfirmed ? <>
          <label htmlFor="guest-offering">What are you living through?</label>
          <textarea id="guest-offering" value={offering} onChange={e => setOffering(e.target.value)} maxLength={2000} rows={4} required />
          <button className={styles.button} disabled={loading || !offering.trim()}>{loading ? 'Preparing your opening…' : 'Receive the opening'}</button>
        </> : !checkingReadingAccess && onReadingConfirmed && <ReadingInvitationNotice onConfirmed={onReadingConfirmed} />}
      </form>}
      {mode === 'preview' && <div className={styles.passage}>{text.split(/\n\s*\n/).map((p, i) => <p key={i}>{p}</p>)}</div>}
      {mode === 'used' && <p className={styles.lead}>Your guest opening has already been used in this browser. There isn't a saved copy to return to.</p>}
      {invitation && <section className={styles.invitation} aria-label="Seeker membership">
        <p className={styles.kicker}>SEEKER MEMBERSHIP</p>
        {mode === 'preview' && <h2>A thread to return to</h2>}
        <p>For when an opening leaves you with a question worth coming back to. Seeker is the membership for full myth readings.</p>
        <p className={styles.price}>$10 <span>USD / month</span></p>
        <a className={styles.button} href="/membership">About Seeker</a>
        <p className={styles.notice}>Membership doesn't unlock or save this guest opening.</p>
      </section>}
      {mode === 'crisis' && <div className={styles.passage}>{text.split(/\n\s*\n/).map((p, i) => <p key={i}>{p}</p>)}</div>}
      {mode === 'support' && <p className={styles.lead}>This turn did not use a guest reading. Human support is available if you need it.</p>}
      {mode === 'unavailable' && <p className={styles.lead}>The guest opening isn't available right now. You can try again later.</p>}
      {mode === 'in_progress' && <p className={styles.lead}>This browser already has a request in progress. A refresh in a few minutes can check its status.</p>}
      <footer className={styles.footer}>
        {onReturn && mode === 'available' && <button type="button" className={styles.back} onClick={onReturn}>Return to the threshold</button>}
        <CrisisHelpLink />
      </footer>
    </div>
  </main>;
}
