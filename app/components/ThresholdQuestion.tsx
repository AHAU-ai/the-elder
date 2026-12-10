'use client';

// app/components/ThresholdQuestion.tsx
//
// The one-tap question: the first thing a new seeker meets inside the door,
// before the lineage wheel. One tap on a card carries that question through
// lineage-select and prefills the editable question in the council. The five
// cards are the council's existing curated questions (lib/councilQuestions.ts),
// unchanged; "speak in your own words" skips ahead to the same free-text
// council the seeker would have met before this phase existed.
//
// Rendered by Threshold.tsx as the 'question' phase, inside the same
// hoisted-FireAtmosphere + PhaseFade pattern as every other beat, so the
// fire lit at the threshold never resets.

import { C } from './LintelShared';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { COUNCIL_QUESTION_KEYS } from '../../lib/councilQuestions';

export default function ThresholdQuestion({
  onChoose,
  onOwnWords,
}: {
  onChoose: (questionText: string) => void;
  onOwnWords: () => void;
}) {
  const { t } = useLanguage();
  return (
    <div style={{
      minHeight: 'var(--vh-full)',
      background: 'transparent', // CeremonyGround paints the floor -- see lineage-select
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      fontFamily: "'Gentium Plus', Georgia, 'Times New Roman', serif",
      position: 'relative',
      zIndex: 1,
      padding: '24px 20px',
    }}>
      <p style={{
        color: C.bone,
        fontStyle: 'italic',
        fontSize: '1.15rem',
        lineHeight: 1.6,
        textAlign: 'center',
        margin: '0 0 26px',
        maxWidth: 460,
      }}>
        {t('threshold_question.prompt')}
      </p>
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 230px), 1fr))',
        gap: 8,
        width: '100%',
        maxWidth: 560,
      }}>
        {COUNCIL_QUESTION_KEYS.map(([labelKey, textKey], i) => (
          <button key={i} onClick={() => onChoose(t(textKey))}
            style={{
              background: 'transparent',
              border: `1px solid rgba(212,168,67,0.17)`,
              color: C.ash,
              fontFamily: "'Gentium Plus',Georgia,serif", fontSize: '1rem', minHeight: 44, padding: '10px 13px',
              cursor: 'pointer', textAlign: 'left', lineHeight: 1.5, fontStyle: 'italic',
              transition: 'border-color 0.25s, color 0.25s',
            }}
          >{t(labelKey)}</button>
        ))}
      </div>
      <button onClick={onOwnWords} style={{
        background: 'transparent', border: 'none', color: C.smoke,
        fontFamily: "'Gentium Plus',Georgia,serif", fontSize: '0.72rem', letterSpacing: '0.2em',
        cursor: 'pointer', textTransform: 'uppercase', minHeight: 44, padding: '4px 8px', opacity: 1,
        marginTop: 18,
      }}>
        {t('threshold_question.own_words')} {String.fromCharCode(8594)}
      </button>
    </div>
  );
}
