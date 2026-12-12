'use client';

// app/components/CouncilMore.tsx
//
// S1 progressive disclosure: the one small "more" control near the fire.
// It gathers what used to be scattered chrome -- the deeper-paths tab
// toggle (Council / Mythology / Archetypes), the fire's corner sound
// button, and Share (once the reading has a kept card) -- into a single
// quiet control fixed at the sound button's old bottom-right spot. No
// feature is removed: every item here calls the same handlers the old
// controls called. The panel never steals focus, plays no sound, and
// closes on Escape, on an outside tap, or when an item is chosen.
//
// Rendered at the CouncilTabs root so it persists across tab switches.
// position:fixed is safe here for the same reason FireAtmosphere's
// corner button was: every ancestor (PhaseFade included) is
// opacity-only, so no transform becomes its containing block.

import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';

export type CouncilMoreTab = 'council' | 'mythology' | 'archetypes';

interface CouncilMoreProps {
  accent: string;
  /** Threshold's sound preference; the sound item only appears when the
   *  fire is allowed to speak at all. */
  soundEnabled?: boolean;
  /** Runtime mute, owned by Threshold and applied by FireAtmosphere. */
  muted?: boolean;
  onMutedChange?: (muted: boolean) => void;
  onShowTab: (tab: CouncilMoreTab) => void;
  /** Share is offered only while the reading actually has a card (a kept
   *  gift) -- an honest absence, never a dead button. */
  canShare?: boolean;
  onShare?: () => void;
}

export default function CouncilMore({ accent, soundEnabled = false, muted = false, onMutedChange, onShowTab, canShare = false, onShare }: CouncilMoreProps) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') setOpen(false); }
    function onPointer(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onPointer);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onPointer);
    };
  }, [open]);

  const items: { key: string; label: string; action: () => void }[] = [
    { key: 'council',    label: t('council.title'),          action: () => onShowTab('council') },
    { key: 'mythology',  label: t('council.tab_mythology'),  action: () => onShowTab('mythology') },
    { key: 'archetypes', label: t('council.tab_archetypes'), action: () => onShowTab('archetypes') },
  ];
  if (soundEnabled && onMutedChange) {
    items.push({ key: 'sound', label: muted ? t('journal.unmute') : t('journal.mute'), action: () => onMutedChange(!muted) });
  }
  if (canShare && onShare) {
    items.push({ key: 'share', label: t('card.share'), action: onShare });
  }

  return (
    <div ref={rootRef} style={{ position: 'fixed', bottom: 22, right: 22, zIndex: 9998, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}>
      {open && (
        <div
          role="group"
          aria-label={t('council.more')}
          style={{
            display: 'flex', flexDirection: 'column', gap: 2, minWidth: 180,
            background: 'rgba(10,8,6,0.92)', border: `1px solid ${accent}44`,
            padding: 6,
          }}
        >
          {items.map(item => (
            <button
              key={item.key}
              type="button"
              onClick={() => { setOpen(false); item.action(); }}
              style={{
                background: 'transparent', border: 'none',
                color: '#c4b89a',
                fontFamily: "'Gentium Plus',Georgia,serif", fontSize: '0.68rem',
                letterSpacing: '0.14em', textTransform: 'uppercase', textAlign: 'left',
                padding: '10px 12px', minHeight: 40, cursor: 'pointer',
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        aria-label={t('council.more')}
        title={t('council.more')}
        style={{
          background: 'rgba(10,8,6,0.72)',
          border: `1px solid ${accent}55`,
          borderRadius: 18,
          color: accent,
          fontFamily: "'Gentium Plus',Georgia,serif", fontSize: '0.6rem',
          letterSpacing: '0.2em', textTransform: 'uppercase',
          padding: '9px 16px', minHeight: 36,
          cursor: 'pointer', opacity: 0.85,
        }}
      >
        {t('council.more')}
      </button>
    </div>
  );
}
