'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import type { MessageKey } from '../../lib/i18n/translate';

const destinations = [
  { href: '/', label: 'nav.fire' },
  { href: '/journal', label: 'nav.journal' },
  { href: '/letters', label: 'nav.letters' },
  { href: '/tree', label: 'nav.tree' },
  { href: '/about', label: 'nav.about' },
  { href: '/lineages', label: 'nav.lineages' },
] as const satisfies ReadonlyArray<{ href: string; label: MessageKey }>;

// One dwelling, not five pages (docs/inhabiting-the-elder.md, M3): the rooms
// stand around the hearth, and the hearth -- The Fire -- is always the one
// lit thing between them. Every room is open from the first visit; nothing
// here unlocks, counts, or shows progress.
const rooms = destinations.filter(({ href }) => href !== '/');
const hearth = destinations[0];
const leftRooms = rooms.slice(0, 2);   // Journal, Letters
const rightRooms = rooms.slice(2);     // Tree, About, Lineages

// A route counts as secondary when it IS a destination or lives UNDER one
// (e.g. /lineages/maya) -- so the wayfinding header stays up across each
// lineage's pages, not just on the bare routes.
const isSecondaryPath = (pathname: string) =>
  destinations.some(
    ({ href }) => href !== '/' && (pathname === href || pathname.startsWith(href + '/')),
  );

// Marks the room you're inside, including anything under it.
const isCurrentPath = (pathname: string, href: string) =>
  href !== '/' && (pathname === href || pathname.startsWith(href + '/'));

export default function AppWayfinding({
  placement = 'header',
}: {
  placement?: 'header' | 'footer';
}) {
  const pathname = usePathname();
  const { t } = useLanguage();

  if (placement === 'header' && !isSecondaryPath(pathname)) return null;
  if (placement === 'footer' && pathname !== '/') return null;

  const renderItem = ({ href, label }: (typeof destinations)[number], isHearth = false) => {
    const current = isCurrentPath(pathname, href);
    return (
      <li key={href}>
        <Link
          className={'app-wayfinding__link' + (isHearth ? ' app-wayfinding__link--hearth' : '')}
          href={href}
          aria-current={current ? 'page' : undefined}
        >
          {t(label)}
        </Link>
      </li>
    );
  };

  const navigation = placement === 'header' ? (
    <nav className="app-wayfinding__nav" aria-label={t('nav.aria')}>
      <ul className="app-wayfinding__list">
        {leftRooms.map((d) => renderItem(d))}
        {renderItem(hearth, true)}
        {rightRooms.map((d) => renderItem(d))}
      </ul>
    </nav>
  ) : (
    <nav className="app-wayfinding__nav" aria-label={t('nav.aria')}>
      <ul className="app-wayfinding__list">
        {destinations.map(({ href, label }) => {
          const current = isCurrentPath(pathname, href);
          return (
            <li key={href}>
              <Link
                className="app-wayfinding__link"
                href={href}
                aria-current={current ? 'page' : undefined}
              >
                {t(label)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );

  return placement === 'header'
    ? <header className="app-wayfinding">{navigation}</header>
    : <div className="app-wayfinding app-wayfinding--footer">{navigation}</div>;
}
