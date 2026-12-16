// app/lineages/[lineage]/sources/page.tsx
// Route: /lineages/<key>/sources -- the canon this voice draws from.

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LINEAGES, isPublicLineageKey } from '@/lib/lineages';
import { LINEAGE_PAGE_KEYS } from '@/lib/lineageContent';
import LineageSources from './LineageSources';

export function generateStaticParams() {
  return LINEAGE_PAGE_KEYS.map((lineage) => ({ lineage }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lineage: string }>;
}): Promise<Metadata> {
  const { lineage } = await params;
  if (!isPublicLineageKey(lineage)) return {};
  return { title: `Sources — ${LINEAGES[lineage].label} — The Elder` };
}

export default async function LineageSourcesPage({
  params,
}: {
  params: Promise<{ lineage: string }>;
}) {
  const { lineage } = await params;
  if (!isPublicLineageKey(lineage)) notFound();
  return <LineageSources lineageKey={lineage} />;
}
