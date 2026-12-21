'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { LINEAGES, type LineageKey } from '@/lib/lineages';
import { isMotif, motifs, type Motif, type World, type WorldCard } from '@/lib/yourWorld/model';
import s from './world.module.css';

const titleCase = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);
const lineageName = (key: string) => Object.hasOwn(LINEAGES, key) ? LINEAGES[key as LineageKey].label : 'The Elder';
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' });
type Save = (payload: Record<string, unknown>, message: string) => Promise<void>;

function Card({ card, world, save, busy }: { card: WorldCard; world: World; save: Save; busy: boolean }) {
  const [confirm, setConfirm] = useState(false);
  const symbol = world.symbols.find(m => m.lineageKey === card.lineageKey);
  const source = symbol?.sourceVisitId === card.visitId;
  const [selection, setSelection] = useState<Motif>(card.motif ?? 'lantern');
  const motif = source ? symbol?.motif : card.motif;
  const displayLabel = symbol && (source || card.symbolId === symbol.id) ? symbol.label : motif && titleCase(motif);
  function reflect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save({ action: 'reflect', id: card.visitId, note: new FormData(event.currentTarget).get('note') }, 'Your reflection was saved.');
  }
  return <article className={s.card}>
    {card.image === 'ready' ? (
      // This session-bound URL must not go through a shared image optimizer.
      <figure className={s.illustration}>
        <img className={s.art} src={`/api/your-world?image=${card.visitId}`} loading="lazy" alt="" />
        <figcaption>AI illustration</figcaption>
      </figure>
    ) : <div className={s.imageState}>{card.image === 'pending' ? 'Illustration pending' : card.image === 'unavailable' ? 'Illustration unavailable' : 'Reading'}</div>}
    <div className={s.cardBody}>
      <p className={s.kicker}>{lineageName(card.lineageKey)} · <time dateTime={card.date}>{dateFormat.format(new Date(card.date))}</time></p>
      <h3>{card.title}</h3>
      {displayLabel && <p className={s.symbolNote}>{source ? 'You chose' : 'Carried image'}: <strong>{displayLabel}</strong></p>}
      <details className={s.details}>
        <summary>Read this again</summary>
        <p className={s.reading}>{card.text}</p>
      </details>
      <form className={s.form} onSubmit={reflect}>
        <label htmlFor={`reflection-${card.visitId}`}>What does this image mean to you now?</label>
        <textarea key={card.reflection} id={`reflection-${card.visitId}`} name="note" rows={2} maxLength={600} defaultValue={card.reflection} placeholder="Optional. Stays in Your World." />
        <button disabled={busy} type="submit">Save reflection</button>
      </form>
      {world.settings.enabled && world.paid && !symbol && (
        <details className={s.details}>
          <summary>Choose an image to carry</summary>
          <form className={s.form} onSubmit={event => {
            event.preventDefault();
            const label = new FormData(event.currentTarget).get('label');
            void save({ action: 'keep', id: card.visitId, motif: selection, label: label || titleCase(selection) }, 'You chose an image to carry.');
          }}>
            <p>Choose a motif that stayed with you. It can return in a new reading in this lineage, if it fits.</p>
            <label htmlFor={`motif-${card.visitId}`}>Motif</label>
            <select id={`motif-${card.visitId}`} value={selection} onChange={e => { if (isMotif(e.target.value)) setSelection(e.target.value); }}>
              {Object.keys(motifs).map(key => <option key={key} value={key}>{titleCase(key)}</option>)}
            </select>
            <label htmlFor={`label-${card.visitId}`}>Private name (optional)</label>
            <input id={`label-${card.visitId}`} name="label" maxLength={48} placeholder={titleCase(selection)} />
            <button type="submit" disabled={busy}>Keep this image</button>
          </form>
        </details>
      )}
      {confirm ? <div className={s.inline}>
        <p>Remove this card, its illustration and reflection? If you chose to carry an image here, that image stops returning. The reading remains in your Journal.</p>
        <button disabled={busy} type="button" onClick={() => void save({ action: 'remove', id: card.visitId }, 'Card removed from Your World.')}>Remove card</button>
        <button type="button" onClick={() => setConfirm(false)}>Cancel</button>
      </div> : <button type="button" className={s.quiet} onClick={() => setConfirm(true)}>Remove from Your World</button>}
    </div>
  </article>;
}

export default function WorldRoom() {
  const [world, setWorld] = useState<World | null>(null);
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const load = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch(`/api/your-world?page=${page}`, { signal, cache: 'no-store' });
    if (!response.ok) throw new Error(response.status === 401 ? 'sign-in' : 'load');
    const data: World = await response.json();
    if (!signal?.aborted) setWorld(data);
  }, [page]);
  useEffect(() => {
    const abort = new AbortController();
    setLoading(true);
    setError('');
    void load(abort.signal).catch(reason => {
      if (!abort.signal.aborted) setError(reason.message === 'sign-in' ? 'Please sign in again to open Your World.' : 'Your World could not be loaded.');
    }).finally(() => { if (!abort.signal.aborted) setLoading(false); });
    return () => abort.abort();
  }, [load]);

  const save: Save = async (payload, success) => {
    setBusy(true);
    setMessage('');
    setError('');
    try {
      const response = await fetch('/api/your-world', { method: 'POST', cache: 'no-store',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      if (!response.ok) {
        setError(response.status === 409 ? 'That change is no longer available. Refresh to see the current state.' : 'The change could not be confirmed. Refresh before trying again.');
        return;
      }
      setMessage(success);
      try { await load(); } catch { setError('The change was saved, but the page could not refresh.'); }
    } catch { setError('The change could not be confirmed. Refresh before trying again.'); }
    finally { setBusy(false); }
  };

  if (!world || loading) return <section className={s.panel} aria-live="polite">
    <p>{loading ? 'Opening Your World…' : error}</p>
    {!loading && <Link href="/journal">Back to the Journal</Link>}
  </section>;

  const { enabled, images } = world.settings;
  return <>
    <details className={`${s.panel} ${s.settings}`} open={world.cards.length === 0 ? true : undefined}>
      <summary>Choose what returns <span className={s.state}>{enabled ? 'On' : 'Off'}</span></summary>
      <p>When Your World is on, new eligible readings appear here and can include a motif you chose in the same lineage. Turning it off stops new cards and this kind of recall. It leaves your saved cards in place and does not change the Journal or its own continuity settings.</p>
      {!world.paid && <p>An active membership is needed for new cards and recall. Your existing cards and reflections stay yours.</p>}
      <button type="button" disabled={busy || (!enabled && !world.paid)} onClick={() => void save({ action: 'settings', enabled: !enabled, images: false }, enabled ? 'Your World is off. Saved cards stay here.' : 'Your World is on for new readings.')}>{enabled ? 'Turn Your World off' : 'Turn Your World on'}</button>
      <details className={s.details}>
        <summary>About illustrations <span className={s.state}>{images ? 'On' : 'Off'}</span></summary>
        <p>If you opt in, a new card can get an AI illustration from Google. Only a generic scene and, if chosen, a motif go to Google. Your reading, private names and reflections do not. If you turn images off during a request already in progress, the request may finish, but the illustration will not be saved.</p>
        {!world.imageService && <p>Illustrations are not available right now.</p>}
        <button type="button" disabled={busy || !enabled || (!images && (!world.paid || !world.imageService))}
          onClick={() => void save({ action: 'settings', enabled: true, images: !images }, images ? 'New illustrations are off.' : 'Illustrations are on for new readings.')}>{images ? 'Turn illustrations off' : 'Turn illustrations on'}</button>
      </details>
    </details>
    {world.symbols.length > 0 && <details className={`${s.panel} ${s.settings}`}>
      <summary>Images you carry</summary>
      <p>Renaming is for you. Releasing stops future recall; it does not rewrite old readings or remove existing illustrations.</p>
      {world.symbols.map(symbol => <form className={s.symbolForm} key={`${symbol.id}-${symbol.label}`} onSubmit={event => {
        event.preventDefault();
        void save({ action: 'rename', id: symbol.id, label: new FormData(event.currentTarget).get('label') }, 'Private name saved.');
      }}>
        <label htmlFor={`symbol-${symbol.id}`}>{lineageName(symbol.lineageKey)} · {titleCase(symbol.motif)}</label>
        <input id={`symbol-${symbol.id}`} name="label" defaultValue={symbol.label} required maxLength={48} />
        <div className={s.inline}>
          <button type="submit" disabled={busy}>Rename</button>
          <button type="button" disabled={busy} onClick={() => void save({ action: 'release', id: symbol.id }, 'Image released. It will no longer be recalled.')}>Release</button>
        </div>
      </form>)}
    </details>}
    <section aria-labelledby="yw-readings" className={s.timeline}>
      <div className={s.timelineHead}>
        <h2 id="yw-readings">Your readings</h2>
        <button type="button" disabled={busy} onClick={() => void load().catch(() => setError('Could not refresh your readings.'))}>Refresh</button>
      </div>
      {world.cards.length === 0 && <p className={s.empty}>{page > 0 ? 'No readings on this page.' : 'No readings here yet. Your World starts with the next eligible reading after you turn it on.'}</p>}
      <div className={s.grid}>{world.cards.map(card => <Card key={card.visitId} card={card} world={world} save={save} busy={busy} />)}</div>
      <nav aria-label="Reading history pages" className={s.inline}>
        {page > 0 && <button disabled={busy} onClick={() => setPage(page - 1)}>Newer readings</button>}
        {world.hasMore && page < 50 && <button disabled={busy} onClick={() => setPage(page + 1)}>Older readings</button>}
      </nav>
    </section>
    <div role="status" className={s.notice}>{busy ? 'Saving…' : message}</div>
    {error && <p role="alert" className={`${s.notice} ${s.error}`}>{error}</p>}
  </>;
}
