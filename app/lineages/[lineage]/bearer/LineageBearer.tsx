'use client';

// app/lineages/[lineage]/bearer/LineageBearer.tsx
//
// Who stands behind a voice. Standing is reported in categories, never
// personal names (see lib/lineageContent.ts for the privacy rule), and the
// door to /tradition-bearers is always shown -- that page is the real flow
// for someone with standing to reach the project.

import Link from 'next/link';
import { useLanguage } from '../../../../lib/i18n/LanguageContext';
import { useLocalizedLineages } from '../../../../lib/i18n/useLocalizedLineages';
import { LINEAGE_PAGE_CONTENT } from '../../../../lib/lineageContent';
import type { LineageKey } from '../../../../lib/lineages';
import LineageSigil from '../../../components/LineageSigil';

const FONT_HEADER = "'Inter', Arial, sans-serif";
const FONT_BODY = "'Gentium Plus', Georgia, 'Times New Roman', serif";

export default function LineageBearer({ lineageKey }: { lineageKey: LineageKey }) {
  const { t } = useLanguage();
  const L = useLocalizedLineages();
  const lineage = L[lineageKey];
  const content = LINEAGE_PAGE_CONTENT[lineageKey];
  const accent = lineage.palette.primary;

  return (
    <main
      style={{
        minHeight: 'var(--vh-full)',
        position: 'relative',
        zIndex: 1,
        background: 'transparent',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '72px 20px',
        fontFamily: FONT_BODY,
        color: lineage.palette.text,
        textAlign: 'center',
      }}
    >
      <Link
        href={`/lineages/${lineageKey}`}
        style={{
          fontFamily: FONT_HEADER,
          fontSize: '0.62rem',
          letterSpacing: '0.2em',
          textTransform: 'uppercase',
          color: '#a8916f',
          opacity: 0.8,
          textDecoration: 'none',
          marginBottom: 36,
        }}
      >
        &larr; {lineage.label}
      </Link>

      <LineageSigil lineage={lineage} size={48} />

      <h1
        style={{
          fontFamily: FONT_BODY,
          fontWeight: 400,
          fontSize: '1.6rem',
          margin: '20px 0 6px',
          color: accent,
        }}
      >
        {lineage.teacherTitle}
      </h1>
      <div
        style={{
          fontFamily: FONT_HEADER,
          fontSize: '0.64rem',
          letterSpacing: '0.24em',
          textTransform: 'uppercase',
          color: '#a8916f',
          opacity: 0.85,
        }}
      >
        {t('lineages.bearer_link')} · {lineage.tradition}
      </div>

      {content && (
        <p
          style={{
            maxWidth: 520,
            fontSize: '0.98rem',
            lineHeight: 1.75,
            margin: '30px 0 0',
            opacity: 0.94,
          }}
        >
          {content.bearerNote}
        </p>
      )}

      <Link
        href="/tradition-bearers"
        style={{
          display: 'inline-block',
          marginTop: 40,
          fontFamily: FONT_HEADER,
          fontSize: '0.62rem',
          letterSpacing: '0.2em',
          textTransform: 'uppercase',
          color: accent,
          textDecoration: 'none',
          borderBottom: `1px solid ${accent}59`,
          paddingBottom: 3,
        }}
      >
        {t('lineages.bearer_cta')}
      </Link>
    </main>
  );
}
