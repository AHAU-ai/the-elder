'use client';

// app/components/SourceThread.tsx
//
// C3 (source thread): a quiet tap after the reading that reveals exactly
// what the corpus retrieval returned for THIS telling, carried in the
// response's own provenance -- each passage's source and section, plus the
// passage text itself only when the server included it (which happens only
// for sources lib/corpusDisplayRights.ts marks cleared for display; the
// client never sees text the owner has not cleared). When the response
// names no passages, it says so plainly instead of implying a source that
// was not there. Nothing here is model output and nothing is invented:
// the panel renders response data only.

import { useState } from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';

interface ProvenancePassage {
  id?: unknown;
  source?: unknown;
  section?: unknown;
  text?: unknown;
}

export default function SourceThread({ provenance, accent }: { provenance: Record<string, unknown>; accent: string }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);

  const raw = Array.isArray(provenance?.passages) ? (provenance.passages as ProvenancePassage[]) : [];
  const passages = raw
    .filter((p) => typeof p?.source === 'string' && typeof p?.section === 'string')
    .map((p) => ({
      source: p.source as string,
      section: p.section as string,
      text: typeof p.text === 'string' && p.text.trim() ? (p.text as string) : null,
    }));

  return (
    <div style={{ marginTop: 18, textAlign: 'center' }}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        style={{
          background: 'transparent', border: 'none', color: '#a8916f',
          fontFamily: "'Inter', Arial, sans-serif", fontSize: '0.56rem',
          letterSpacing: '0.2em', textTransform: 'uppercase',
          cursor: 'pointer', opacity: 0.6, padding: '8px 4px', minHeight: 36,
        }}
      >
        {open ? t('shared.hide_trace') : t('reading.source_thread')}
      </button>
      {open && (
        <div style={{
          marginTop: 8, maxWidth: 480, marginLeft: 'auto', marginRight: 'auto',
          textAlign: 'left', lineHeight: 1.8,
        }}>
          {passages.length === 0 ? (
            <div style={{
              fontFamily: "'Gentium Plus', Georgia, serif", fontStyle: 'italic',
              fontSize: '0.82rem', color: '#a8916f', opacity: 0.8, textAlign: 'center',
            }}>
              {t('reading.no_passage')}
            </div>
          ) : (
            passages.map((p, i) => (
              <div key={i} style={{ marginBottom: 14 }}>
                <div style={{
                  fontFamily: "'Inter', Arial, sans-serif", fontSize: '0.6rem',
                  letterSpacing: '0.12em', color: accent, opacity: 0.75,
                  textTransform: 'uppercase',
                }}>
                  {p.source} · {p.section}
                </div>
                {p.text && (
                  <div style={{
                    fontFamily: "'Gentium Plus', Georgia, serif", fontStyle: 'italic',
                    fontSize: '0.88rem', color: '#c4b89a', marginTop: 6,
                    borderLeft: `1px solid ${accent}44`, paddingLeft: 12,
                  }}>
                    {p.text}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
