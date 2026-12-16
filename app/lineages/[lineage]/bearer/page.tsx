// app/lineages/[lineage]/bearer/page.tsx
// Route: /lineages/<key>/bearer -- who stands behind this voice.

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LINEAGES, isPublicLineageKey } from '@/lib/lineages';
import { LINEAGE_PAGE_KEYS } from '@/lib/lineageContent';
import LineageBearer from './LineageBearer';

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
  return { title: `Tradition-bearer — ${LINEAGES[lineage].label} — The Elder` };
}

export default async function LineageBearerPage({
  params,
}: {
  params: Promise<{ lineage: string }>;
}) {
  const { lineage } = await params;
  if (!isPublicLineageKey(lineage)) notFound();
  return <LineageBearer lineageKey={lineage} />;
}
