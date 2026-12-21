'use client';

// MythicJournal.tsx
//
// The returning-user hook: not just a timeline of stored myths, but a
// short synthesis passage that names the pattern across them. Renders the
// synthesis (or an honest "not enough sittings yet" state) above the
// existing per-archetype list, turning the page from a log into a mirror.

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import worldStyles from '@/app/your-world/world.module.css';
import type { ShareCursor } from '@/lib/shareLedger';
import type { LineageKey } from '../../lib/lineages';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { useLocalizedLineages } from '../../lib/i18n/useLocalizedLineages';
import { formatOrdinal } from '../../lib/i18n/format';
import { MARKER_GLYPHS, type MarkerType } from '../../lib/mythopoetics/cardConfig';
import CoreMythStatement from './CoreMythStatement';
import MythStatementSpine from './MythStatementSpine';
import MythPortrait from './MythPortrait';
import FireAtmosphere from './FireAtmosphere';

interface MythEntry {
  id: number;
  lineageKey: string;
  archetypeName: string;
  summary: string;
  peopleCircumstances: string;
  readingCount: number;
  updatedAt: string;
}

interface ArcEntry {
  archetypeName: string;
  count: number;
}

interface ShareSummary {
  id: string;
  line: string;
  marker: string;
  createdAt: string;
  responseCounts: Record<string, number>;
}

interface GuidedJournalEntry {
  id: number;
  lineageKey: string;
  marker: string | null;
  prompt: string;
  response: string;
  createdAt: string;
}

const C = {
  obsidian: '#0a0806',
  gold:     '#d4a843',
  bone:     '#ede0c4',
  ash:      '#c4b89a',
  smoke:    '#a8916f',
};

const shareButtonStyle = { minHeight: 44, padding: '6px 12px', color: C.bone, border: `1px solid ${C.smoke}`, background: C.obsidian, borderRadius: 4, cursor: 'pointer' };

export default function MythicJournal({ showWorld = false }: { showWorld?: boolean }) {
  const { t, tp, locale, intlLocale, languageName } = useLanguage();
  const L = useLocalizedLineages();
  const ordinal = (n: number) => formatOrdinal(locale, n);
  const [checked,  setChecked]  = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [myths,    setMyths]    = useState<MythEntry[] | null>(null);
  const [arc,      setArc]      = useState<Record<string, number>>({});
  const [synthesis, setSynthesis] = useState<string | null>(null);
  const [crossLineagePattern, setCrossLineagePattern] = useState<string | null>(null);
  const [readingCount, setReadingCount] = useState(0);
  const [shares, setShares] = useState<ShareSummary[] | null>(null);
  const [shareCursor, setShareCursor] = useState<ShareCursor | null>(null);
  const [confirmShareRemoval, setConfirmShareRemoval] = useState<string | null>(null);
  const [shareAction, setShareAction] = useState<'remove' | 'more' | null>(null);
  const shareLock = useRef(false);
  const [shareNotice, setShareNotice] = useState<{ text: string; error?: boolean } | null>(null);
  // Which share ids have a response count higher than what this browser
  // last saw (elder_share_seen_<id> in localStorage) -- these get a flare
  // on this render only. The lighter half of "closing the loop visibly":
  // SharedCardView.tsx gives the recipient an immediate reaction at the
  // moment they respond; this gives the sender a reaction the next time
  // they check, rather than the flat "3 glyphs received back" count that
  // was the only feedback here before. No push infra exists in this
  // codebase (confirmed absent, not just unbuilt) -- next-view is the
  // honest, buildable-now version of this, not a placeholder for later.
  const [newlyAnswered, setNewlyAnswered] = useState<Set<string>>(new Set());
  const [reflections, setReflections] = useState<GuidedJournalEntry[] | null>(null);

  useEffect(() => {
    fetch('/api/auth/me')
      .then(r => r.json())
      .then(data => {
        if (!data?.email) { setChecked(true); return; }
        setSignedIn(true);
        Promise.all([
          fetch('/api/myth').then(r => r.json()).then(d => setMyths(d?.myths ?? [])),
          fetch('/api/myth/arc').then(r => r.json()).then(d => {
            const counts: Record<string, number> = {};
            (d?.arc ?? []).forEach((a: ArcEntry) => { counts[a.archetypeName] = a.count; });
            setArc(counts);
          }),
          fetch(`/api/journal?languageName=${encodeURIComponent(languageName)}`).then(r => r.json()).then(d => {
            setSynthesis(d?.synthesis ?? null);
            setCrossLineagePattern(d?.crossLineagePattern ?? null);
            setReadingCount(d?.readingCount ?? 0);
          }),
          fetch('/api/share/mine', { cache: 'no-store' }).then(r => {
            if (!r.ok) throw new Error('Share history unavailable');
            return r.json();
          }).then(d => {
            const list: ShareSummary[] = d?.shares ?? [];
            setShares(list);
            setShareCursor(d?.older ?? null);
            const fresh = new Set<string>();
            list.forEach(s => {
              const total = Object.values(s.responseCounts).reduce((a, b) => a + b, 0);
              const key = `elder_share_seen_${s.id}`;
              let seen = 0;
              try { seen = Number(localStorage.getItem(key) ?? 0); } catch { /* private mode */ }
              if (total > seen) fresh.add(s.id);
              try { localStorage.setItem(key, String(total)); } catch { /* private mode — flares every visit instead of once; acceptable degrade */ }
            });
            setNewlyAnswered(fresh);
          }).catch(() => { setShares([]); setShareNotice({ text: 'Shared links could not be loaded. Refresh this page to try again.', error: true }); }),
          fetch('/api/guided-journal').then(r => r.json()).then(d => setReflections(d?.entries ?? [])).catch(() => setReflections([])),
        ]).finally(() => setChecked(true));
      })
      .catch(() => setChecked(true));
  }, []);

  // Switching language re-asks only for the synthesis (in the new language);
  // the rest of the page's data is language-independent.
  const firstLang = useRef(languageName);
  useEffect(() => {
    if (firstLang.current === languageName) return;
    firstLang.current = languageName;
    fetch(`/api/journal?languageName=${encodeURIComponent(languageName)}`)
      .then(r => r.json())
      .then(d => {
        setSynthesis(d?.synthesis ?? null);
        setCrossLineagePattern(d?.crossLineagePattern ?? null);
      })
      .catch(() => {});
  }, [languageName]);

  async function removePublicLink(id: string) {
    if (shareLock.current) return;
    shareLock.current = true;
    setShareAction('remove');
    setShareNotice(null);
    try {
      const res = await fetch(`/api/share/${encodeURIComponent(id)}`, { method: 'DELETE', cache: 'no-store' });
      if (!res.ok || (await res.json()).ok !== true) throw new Error('Removal not confirmed');
      setShares(previous => previous?.filter(share => share.id !== id) ?? []);
      setConfirmShareRemoval(null);
      try { localStorage.removeItem(`elder_share_seen_${id}`); } catch { /* private mode */ }
      setShareNotice({ text: 'The public link and its reactions were removed.' });
    } catch {
      setShareNotice({ error: true, text: 'Removal could not be confirmed. Refresh your Journal before trying again.' });
    } finally {
      setShareAction(null);
      shareLock.current = false;
    }
  }

  async function loadOlderLinks() {
    if (!shareCursor || shareLock.current) return;
    shareLock.current = true;
    setShareAction('more');
    setShareNotice(null);
    try {
      const query = new URLSearchParams({ beforeId: shareCursor.id, beforeTime: shareCursor.time });
      const res = await fetch(`/api/share/mine?${query}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('Older shared links unavailable');
      const data = await res.json();
      const older: ShareSummary[] = data.shares ?? [];
      setShares(previous => {
        const existing = new Set(previous?.map(share => share.id));
        return [...(previous ?? []), ...older.filter(share => !existing.has(share.id))];
      });
      setShareCursor(data.older ?? null);
    } catch {
      setShareNotice({ error: true, text: 'Older links could not be loaded. Try again.' });
    } finally {
      setShareAction(null);
      shareLock.current = false;
    }
  }

  return (
    <div style={{
      minHeight: 'var(--vh-full)',
      background: C.obsidian,
      color: C.bone,
      fontFamily: "'Gentium Plus', Georgia, 'Times New Roman', serif",
      padding: '54px 20px 90px',
      position: 'relative',
    }}>
      {/* Found during the transition-consistency audit: every other
          ceremonial screen has fire ambience; this one had none at
          all -- a real discontinuity, not a deliberate choice. Calm,
          low baseline (this is a reading page, not an active reading). */}
      <FireAtmosphere intensity={0.1} soundEnabled={false} />
      <div style={{ maxWidth: 640, margin: '0 auto', position: 'relative', zIndex: 2 }}>
        <div style={{ textAlign: 'center', marginBottom: 44 }}>
          <div style={{
            fontFamily: "'Cormorant Garamond', Georgia, serif",
            fontSize: 'clamp(1.6rem, 4vw, 2.3rem)',
            color: C.gold,
            letterSpacing: '0.2em',
            marginBottom: 10,
          }}>
            {t('journal_page.title')}
          </div>
          <div style={{ fontStyle: 'italic', color: C.ash, fontSize: '0.92rem' }}>
            {t('journal_page.subtitle')}
          </div>
          {showWorld && checked && signedIn && <Link className={worldStyles.journalLink} href="/your-world" lang="en">Your World →</Link>}
        </div>

        {!checked && (
          <div style={{ textAlign: 'center', color: C.smoke, fontStyle: 'italic', fontSize: '0.9rem' }}>
            &hellip;
          </div>
        )}

        {checked && !signedIn && (
          <div style={{ textAlign: 'center', color: C.ash, fontStyle: 'italic', fontSize: '0.95rem', lineHeight: 1.8 }}>
            {t('journal_page.signed_out')}
          </div>
        )}

        {checked && signedIn && (
          <>
            <MythPortrait />

            <MythStatementSpine />

            {synthesis ? (
              <div style={{
                background: 'rgba(212,168,67,0.05)',
                border: `1px solid ${C.gold}44`,
                padding: '28px 30px',
                marginBottom: 40,
              }}>
                <div style={{
                  fontSize: '0.56rem',
                  letterSpacing: '0.28em',
                  color: C.gold,
                  textTransform: 'uppercase',
                  opacity: 0.85,
                  marginBottom: 14,
                }}>
                  {t('journal_page.seen')}
                </div>
                <div style={{ fontStyle: 'italic', fontSize: '1.02rem', lineHeight: 1.95, color: C.bone }}>
                  {synthesis}
                </div>
              </div>
            ) : null}

            {crossLineagePattern && (
              <div style={{
                background: 'rgba(200,200,200,0.03)',
                border: `1px solid ${C.smoke}44`,
                padding: '22px 26px',
                marginBottom: 40,
              }}>
                <div style={{
                  fontSize: '0.56rem',
                  letterSpacing: '0.28em',
                  color: C.smoke,
                  textTransform: 'uppercase',
                  opacity: 0.85,
                  marginBottom: 12,
                }}>
                  {t('journal_page.no_single_voice')}
                </div>
                <div style={{ fontStyle: 'italic', fontSize: '0.92rem', lineHeight: 1.85, color: C.ash }}>
                  {crossLineagePattern}
                </div>
              </div>
            )}

            {!synthesis && (
              <div style={{
                textAlign: 'center',
                color: C.ash,
                fontStyle: 'italic',
                fontSize: '0.92rem',
                lineHeight: 1.8,
                marginBottom: 40,
                opacity: 0.85,
              }}>
                {t('journal_page.few_more', { count: readingCount })}
              </div>
            )}

            {myths !== null && myths.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
                {myths.map(m => {
                  const lineage = L[m.lineageKey as LineageKey];
                  const accent = lineage?.palette?.primary ?? C.gold;
                  const count = arc[m.archetypeName];
                  return (
                    <div key={m.id} style={{
                      background: 'rgba(8,6,4,0.93)',
                      border: `1px solid ${accent}44`,
                      padding: '22px 26px',
                    }}>
                      <div style={{ fontSize: '1.0rem', fontStyle: 'italic', color: C.bone, marginBottom: 6 }}>
                        {m.archetypeName}
                      </div>
                      <div style={{ fontSize: '0.68rem', color: C.smoke, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 10 }}>
                        {lineage?.tradition ?? m.lineageKey} · {tp('time.reading_count', m.readingCount)}
                      </div>
                      {count >= 2 && (
                        <div style={{ fontSize: '0.72rem', color: accent, fontStyle: 'italic', marginBottom: 10 }}>
                          {t('myth.arc_repeat', { ordinal: ordinal(count), archetype: m.archetypeName })}
                        </div>
                      )}
                      <div style={{ fontSize: '0.86rem', color: C.ash, lineHeight: 1.7 }}>
                        {m.summary}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {reflections !== null && reflections.length > 0 && (
              <div style={{ marginTop: 48 }}>
                <div style={{
                  fontSize: '0.56rem',
                  letterSpacing: '0.28em',
                  color: C.gold,
                  textTransform: 'uppercase',
                  opacity: 0.85,
                  marginBottom: 18,
                  textAlign: 'center',
                }}>
                  {t('journal_page.reflections')}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                  {reflections.map(r => {
                    const lineage = L[r.lineageKey as LineageKey];
                    const accent = lineage?.palette?.primary ?? C.gold;
                    return (
                      <div key={r.id} style={{
                        background: 'rgba(8,6,4,0.93)',
                        border: `1px solid ${accent}33`,
                        padding: '22px 26px',
                      }}>
                        <div style={{ fontSize: '0.72rem', color: accent, fontStyle: 'italic', lineHeight: 1.6, marginBottom: 12, opacity: 0.9 }}>
                          {r.prompt}
                        </div>
                        <div style={{ fontSize: '0.9rem', color: C.bone, lineHeight: 1.85, whiteSpace: 'pre-wrap' }}>
                          {r.response}
                        </div>
                        <div style={{ fontSize: '0.6rem', color: C.smoke, letterSpacing: '0.1em', textTransform: 'uppercase', marginTop: 14, opacity: 0.75 }}>
                          {lineage?.tradition ?? r.lineageKey} · {new Date(r.createdAt).toLocaleDateString(intlLocale, { year: 'numeric', month: 'short', day: 'numeric' })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {shares !== null && (shares.length > 0 || shareCursor || shareNotice) && (
              <div style={{ marginTop: 48 }}>
                <div style={{
                  fontSize: '0.56rem',
                  letterSpacing: '0.28em',
                  color: C.gold,
                  textTransform: 'uppercase',
                  opacity: 0.85,
                  marginBottom: 18,
                  textAlign: 'center',
                }}>
                  {t('journal_page.offered')}
                </div>
                <style>{`
                  @keyframes elderShareRowGlow {
                    0%   { box-shadow: 0 0 0 1px ${C.gold}88, 0 0 0 0 ${C.gold}00; }
                    40%  { box-shadow: 0 0 0 1px ${C.gold}, 0 0 24px 2px ${C.gold}55; }
                    100% { box-shadow: 0 0 0 1px ${C.gold}44, 0 0 0 0 ${C.gold}00; }
                  }
                `}</style>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {shares.map(s => {
                    const total = Object.values(s.responseCounts).reduce((a, b) => a + b, 0);
                    const isNew = newlyAnswered.has(s.id);
                    return (
                      <div key={s.id} style={{
                        position: 'relative',
                        border: `1px solid ${C.smoke}33`,
                        padding: '14px 18px',
                        fontSize: '0.82rem',
                        color: C.ash,
                        animation: isNew ? 'elderShareRowGlow 3s ease-out both' : undefined,
                      }}>
                        {isNew && (
                          <div style={{
                            position: 'absolute',
                            top: -8,
                            right: 12,
                            fontSize: '0.52rem',
                            letterSpacing: '0.2em',
                            color: C.gold,
                            background: C.obsidian,
                            padding: '1px 8px',
                            textTransform: 'uppercase',
                          }}>
                            {t('journal_page.glyph_came_back')}
                          </div>
                        )}
                        <div style={{ fontStyle: 'italic', marginBottom: 6 }}>"{s.line}"</div>
                        <div style={{ fontSize: '0.68rem', color: C.smoke, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          {total === 0 ? (
                            t('journal_page.no_answer')
                          ) : (
                            <>
                              <span>{tp('journal_page.glyphs', total)}</span>
                              {Object.entries(s.responseCounts).map(([marker, count]) => (
                                <span key={marker} style={{ color: isNew ? C.gold : C.smoke, fontSize: '0.9rem' }} title={`${marker}: ${count}`}>
                                  {MARKER_GLYPHS[marker as MarkerType] ?? '◇'}
                                  {count > 1 && <span style={{ fontSize: '0.6rem', verticalAlign: 'super' }}>{count}</span>}
                                </span>
                              ))}
                            </>
                          )}
                        </div>
                        <div lang="en" style={{ marginTop: 10 }}>
                          {confirmShareRemoval === s.id ? <div role="group" aria-label="Confirm public link removal">
                            <p style={{ color: C.bone }}>Remove this link and its reactions? This cannot recall images people already saved.</p>
                            <button type="button" disabled={shareAction !== null} onClick={() => void removePublicLink(s.id)} style={shareButtonStyle}>Remove link</button>{' '}
                            <button type="button" disabled={shareAction !== null} onClick={() => setConfirmShareRemoval(null)} style={shareButtonStyle}>Cancel</button>
                          </div> : <button type="button" disabled={shareAction !== null} onClick={() => { setConfirmShareRemoval(s.id); setShareNotice(null); }} style={shareButtonStyle}>Remove public link</button>}
                        </div>
                      </div>
                    );
                  })}
                </div>
                {shareCursor && <button type="button" lang="en" disabled={shareAction !== null} onClick={() => void loadOlderLinks()} style={shareButtonStyle}>Load older public links</button>}
                {shareNotice && <p lang="en" role={shareNotice.error ? 'alert' : 'status'} style={{ color: C.bone }}>{shareNotice.text}</p>}
              </div>
            )}

            <CoreMythStatement />
          </>
        )}
      </div>
    </div>
  );
}
