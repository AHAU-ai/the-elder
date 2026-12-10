'use client';

// app/lineages/[lineage]/LineageHome.tsx
//
// The body of a lineage's page. Display fields (label, tradition, teacher,
// invocation, fragment translation) come localized from
// useLocalizedLineages; the longer description and bearer note are
// English-only for now (see lib/lineageContent.ts). Palette accents stay
// confined to this page's own content -- no re-skinning of shared chrome
// (docs/fire-container-decision.md, C7).

import Link from 'next/link';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { useLocalizedLineages } from '../../../lib/i18n/useLocalizedLineages';
import { LINEAGE_PAGE_CONTENT } from '../../../lib/lineageContent';
import type { LineageKey } from '../../../lib/lineages';
import LineageSigil from '../../components/LineageSigil';

const FONT_HEADER = "'Inter', Arial, sans-serif";
const FONT_BODY = "'Gentium Plus', Georgia, 'Times New Roman', serif";

export default function LineageHome({ lineageKey }: { lineageKey: LineageKey }) {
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
        href="/lineages"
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
        &larr; {t('lineages.back_to_all')}
      </Link>

      <LineageSigil lineage={lineage} size={64} activated />

      <h1
        style={{
          fontFamily: FONT_BODY,
          fontWeight: 400,
          fontSize: '2rem',
          margin: '22px 0 6px',
          color: accent,
        }}
      >
        {lineage.label}
      </h1>
      <div
        style={{
          fontFamily: FONT_HEADER,
          fontSize: '0.66rem',
          letterSpacing: '0.24em',
          textTransform: 'uppercase',
          color: '#a8916f',
          opacity: 0.85,
        }}
      >
        {lineage.teacherTitle}
      </div>

      {lineage.borderFragment !== '' && (
        <div style={{ marginTop: 26, opacity: 0.85 }}>
          <div style={{ fontSize: '1.05rem', color: accent }}>{lineage.borderFragment}</div>
          <div style={{ fontStyle: 'italic', fontSize: '0.85rem', color: '#a8916f', marginTop: 4 }}>
            {lineage.borderFragmentTranslation}
          </div>
        </div>
      )}

      <p
        style={{
          maxWidth: 560,
          fontStyle: 'italic',
          fontSize: '1.02rem',
          lineHeight: 1.7,
          margin: '30px 0 0',
        }}
      >
        {lineage.invocation}
      </p>

      {content && (
        <section style={{ maxWidth: 560, marginTop: 40 }}>
          <h2
            style={{
              fontFamily: FONT_HEADER,
              fontSize: '0.64rem',
              fontWeight: 400,
              letterSpacing: '0.26em',
              textTransform: 'uppercase',
              color: '#a8916f',
              opacity: 0.8,
              marginBottom: 14,
            }}
          >
            {t('lineages.about_tradition')}
          </h2>
          <p style={{ fontSize: '0.98rem', lineHeight: 1.75, margin: 0, opacity: 0.94 }}>
            {content.description}
          </p>
        </section>
      )}

      <Link
        href={`/?lineage=${lineageKey}`}
        style={{
          display: 'inline-block',
          marginTop: 44,
          padding: '14px 34px',
          border: `1px solid ${accent}66`,
          color: accent,
          fontFamily: FONT_BODY,
          fontSize: '0.8rem',
          letterSpacing: '0.22em',
          textTransform: 'uppercase',
          textDecoration: 'none',
          borderRadius: 2,
        }}
      >
        {t('lineages.sit_with', { teacher: lineage.teacherTitle })}
      </Link>

      <nav
        style={{
          marginTop: 34,
          display: 'flex',
          gap: 26,
          fontFamily: FONT_HEADER,
          fontSize: '0.62rem',
          letterSpacing: '0.2em',
          textTransform: 'uppercase',
        }}
      >
        <Link
          href={`/lineages/${lineageKey}/sources`}
          style={{ color: '#a8916f', textDecoration: 'none', borderBottom: '1px solid rgba(168,145,111,0.35)' }}
        >
          {t('lineages.sources_link')}
        </Link>
        <Link
          href={`/lineages/${lineageKey}/bearer`}
          style={{ color: '#a8916f', textDecoration: 'none', borderBottom: '1px solid rgba(168,145,111,0.35)' }}
        >
          {t('lineages.bearer_link')}
        </Link>
      </nav>
    </main>
  );
}
