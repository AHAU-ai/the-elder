'use client';

// app/lineages/LineageIndex.tsx
//
// The /lineages index: the same wheel the fire uses at lineage-select,
// reused as navigation -- a tap carries the seeker to that lineage's own
// page instead of into the council. skipActivation both because the
// crossing belongs to the fire, and because the activation overlay's
// /api/threshold call has no business running on a public index page.

import { useRouter } from 'next/navigation';
import LineageSelector from '../LineageSelector';
import { useLanguage } from '../../lib/i18n/LanguageContext';

export default function LineageIndex() {
  const router = useRouter();
  const { t } = useLanguage();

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
        padding: '60px 16px',
      }}
    >
      <h1
        style={{
          fontFamily: "'Inter', Arial, sans-serif",
          fontSize: '0.72rem',
          fontWeight: 400,
          letterSpacing: '0.34em',
          textTransform: 'uppercase',
          color: '#a8916f',
          opacity: 0.75,
          margin: '0 0 8px',
        }}
      >
        {t('lineages.index_title')}
      </h1>
      <LineageSelector
        skipActivation
        onSelect={(key) =>
          // "Enter without a lineage" is the 'default' fire: it has no
          // lineage page, so it goes straight to the fire itself.
          key === 'default' ? router.push('/') : router.push(`/lineages/${key}`)
        }
      />
    </main>
  );
}
