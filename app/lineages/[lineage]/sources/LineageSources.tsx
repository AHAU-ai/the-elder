'use client';

// app/lineages/[lineage]/sources/LineageSources.tsx
//
// The canon behind a voice. The anchor list comes from lib/traditions.ts --
// the same map the guardians enforce -- reached through lineageToVoiceKey +
// voiceKeyToTraditionSlug. The Theravada voice (bhikkhu) has no TRADITION_MAP
// entry yet: its anchors must be authored by the lineage holder, not
// invented, so its page leans on the authorized mythicRegister in
// lib/lineages.ts instead (see voiceKeyToTraditionSlug.ts for the rule).

import Link from 'next/link';
import { useLanguage } from '../../../../lib/i18n/LanguageContext';
import { useLocalizedLineages } from '../../../../lib/i18n/useLocalizedLineages';
import { LINEAGES, type LineageKey } from '../../../../lib/lineages';
import { lineageToVoiceKey } from '../../../../lib/lineageToVoiceKey';
import { voiceKeyToTraditionSlug } from '../../../../lib/voiceKeyToTraditionSlug';
import { TRADITION_MAP, type TraditionDescriptor } from '../../../../lib/traditions';

const FONT_HEADER = "'Inter', Arial, sans-serif";
const FONT_BODY = "'Gentium Plus', Georgia, 'Times New Roman', serif";

export default function LineageSources({ lineageKey }: { lineageKey: LineageKey }) {
  const { t } = useLanguage();
  const L = useLocalizedLineages();
  const lineage = L[lineageKey];
  const accent = lineage.palette.primary;

  const slug = voiceKeyToTraditionSlug(lineageToVoiceKey(lineageKey));
  const descriptor = slug
    ? (TRADITION_MAP as Record<string, TraditionDescriptor>)[slug] ?? null
    : null;
  const anchors = descriptor?.canonAnchors ?? null;
  const register = LINEAGES[lineageKey].overlay.mythicRegister;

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

      <h1
        style={{
          fontFamily: FONT_BODY,
          fontWeight: 400,
          fontSize: '1.6rem',
          margin: '0 0 10px',
          color: accent,
        }}
      >
        {t('lineages.sources_link')} — {lineage.tradition}
      </h1>
      <p
        style={{
          maxWidth: 540,
          fontStyle: 'italic',
          fontSize: '0.95rem',
          lineHeight: 1.7,
          color: '#a8916f',
          margin: '0 0 34px',
        }}
      >
        {t('lineages.sources_intro')}
      </p>

      {anchors && (
        <section style={{ maxWidth: 560 }}>
          <h2
            style={{
              fontFamily: FONT_HEADER,
              fontSize: '0.64rem',
              fontWeight: 400,
              letterSpacing: '0.26em',
              textTransform: 'uppercase',
              color: '#a8916f',
              opacity: 0.8,
              marginBottom: 18,
            }}
          >
            {t('lineages.sources_canon')}
          </h2>
          <ul
            style={{
              listStyle: 'none',
              margin: 0,
              padding: 0,
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              gap: '10px 22px',
              fontSize: '0.95rem',
              lineHeight: 1.6,
            }}
          >
            {anchors.map((anchor) => (
              <li key={anchor}>{anchor}</li>
            ))}
          </ul>
        </section>
      )}

      <p
        style={{
          maxWidth: 540,
          fontSize: '0.88rem',
          lineHeight: 1.75,
          opacity: 0.85,
          marginTop: 36,
        }}
      >
        {register}
      </p>
    </main>
  );
}
