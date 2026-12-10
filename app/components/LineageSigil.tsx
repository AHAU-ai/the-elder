// app/components/LineageSigil.tsx
//
// The lineage sigil as a server-safe component (no hooks, no client
// boundary), so the /lineages pages can render it without pulling the whole
// interactive selector client-side. LineageSelector.tsx keeps its own local
// copy with the same geometry -- deliberately: that file is the tuned
// ceremonial path, and sharing a component with it would couple these quiet
// pages to every future change there. If the sigil geometry ever changes in
// lib/lineages.ts, both render it correctly; only the drop-shadow treatment
// could drift.

import type { Lineage } from '../../lib/lineages';

export default function LineageSigil({
  lineage,
  size = 40,
  activated = false,
}: {
  lineage: Pick<Lineage, 'sigil' | 'sigilLabel' | 'palette'>;
  size?: number;
  activated?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 70 70"
      width={size}
      height={size}
      fill="none"
      aria-label={lineage.sigilLabel}
      style={{
        display: 'block',
        filter: activated
          ? `drop-shadow(0 0 14px ${lineage.palette.primary}) drop-shadow(0 0 28px ${lineage.palette.primary}88)`
          : `drop-shadow(0 0 5px ${lineage.palette.primary}55)`,
      }}
    >
      <path
        d={lineage.sigil}
        stroke={lineage.palette.primary}
        strokeWidth={activated ? '1.8' : '1.3'}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        opacity={activated ? 1 : 0.85}
      />
    </svg>
  );
}
