'use client';

// Figure Continuity: the arrival choice (docs/figure-continuity-spec.md v0.2,
// section 3.1). Shown once, when a returning seeker picks the myth their
// confirmed figure is at home in, and ONLY when the server reported the
// capability (/api/user/history?head=1 -> figureContinuity). The choice is made
// each visit and is never persisted: stepping out leaves the figure and every
// kept pairing untouched.
//
// One primary path, two quiet alternatives (S3): when the seeker's last kept
// letter in this lineage is known, the arrival names where the chain paused
// ("Last time we left {figure} at {threshold}") and a single primary Continue
// carries it on; stepping out or choosing another figure stays possible as a
// small secondary answer, never removed. When no kept letter names a
// threshold for this lineage, the original "named yourself" line stands in --
// nothing is invented.
//
// The copy is the vessel speaking plainly, not any lineage's authored voice
// (this codebase never invents un-authored lineage copy; see StageUpOffer's
// own note on the same point). The figure is the seeker's own confirmed words,
// rendered as React text only.

import { useLanguage } from '../../lib/i18n/LanguageContext';

interface Props {
  figureLabel: string;
  accent?: string;
  /** The threshold image from the seeker's most recent kept letter in this
   *  lineage, when one exists (letters are served newest-first). Drives the
   *  "Last time we left ..." line; null falls back to the named-yourself line. */
  leftAt?: string | null;
  onContinue: () => void;
  onStepOut: () => void;
  onChoose: () => void;
}

const FONT = "'Gentium Plus', Georgia, 'Times New Roman', serif";

export default function FigureArrivalChoice({ figureLabel, accent = '#d4a843', leftAt = null, onContinue, onStepOut, onChoose }: Props) {
  const { t } = useLanguage();
  return (
    <div
      role="group"
      aria-labelledby="figure-arrival-heading"
      style={{
        position: 'relative',
        zIndex: 1,
        width: '100%',
        maxWidth: 520,
        textAlign: 'center',
        fontFamily: FONT,
      }}
    >
      <div
        id="figure-arrival-heading"
        className="fire-shadow"
        style={{
          fontFamily: "'Cormorant Garamond', Georgia, serif",
          fontSize: 'clamp(1.3rem, 3.4vw, 1.9rem)',
          color: '#d4a843',
          letterSpacing: '0.18em',
          marginBottom: 14,
        }}
      >
        {t('arrival.who_sits')}
      </div>

      {leftAt ? (
        <div style={{ fontStyle: 'italic', color: '#c4b89a', fontSize: '0.95rem', lineHeight: 1.8, marginBottom: 30, opacity: 0.85 }}>
          {t('arrival.last_time', { figure: figureLabel, threshold: leftAt })}
        </div>
      ) : (
        <>
          <div style={{ fontStyle: 'italic', color: '#c4b89a', fontSize: '0.95rem', lineHeight: 1.8, marginBottom: 6, opacity: 0.85 }}>
            {t('arrival.named_yourself')}
          </div>
          <div style={{ fontStyle: 'italic', color: '#e8c97a', fontSize: '1.25rem', lineHeight: 1.6, marginBottom: 30, textShadow: `0 0 22px ${accent}55` }}>
            &ldquo;{figureLabel}&rdquo;
          </div>
        </>
      )}

      <div style={{ display: 'grid', gap: 12, marginBottom: 22 }}>
        <button
          type="button"
          onClick={onContinue}
          style={{
            background: accent,
            border: `1px solid ${accent}`,
            color: '#17110a',
            fontFamily: FONT,
            fontStyle: 'italic',
            fontSize: '1.0rem',
            lineHeight: 1.5,
            padding: '14px 20px',
            minHeight: 48,
            cursor: 'pointer',
            borderRadius: 2,
            textAlign: 'center',
          }}
        >
          {t('arrival.continue_as', { figure: figureLabel })}
        </button>
        <div style={{ display: 'flex', gap: 22, justifyContent: 'center', flexWrap: 'wrap' }}>
          <QuietButton onClick={onStepOut}>{t('arrival.step_out')}</QuietButton>
          <QuietButton onClick={onChoose}>{t('arrival.choose_other')}</QuietButton>
        </div>
      </div>

      <div style={{ fontSize: '0.74rem', color: '#a8916f', fontStyle: 'italic', lineHeight: 1.75, opacity: 0.85 }}>
        {t('arrival.footnote')}
      </div>
    </div>
  );
}

function QuietButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        background: 'transparent',
        border: 'none',
        color: '#a8916f',
        fontFamily: FONT,
        fontStyle: 'italic',
        fontSize: '0.78rem',
        letterSpacing: '0.08em',
        padding: '8px 6px',
        minHeight: 40,
        cursor: 'pointer',
        textDecoration: 'underline',
        textUnderlineOffset: 3,
        opacity: 0.8,
      }}
    >
      {children}
    </button>
  );
}
