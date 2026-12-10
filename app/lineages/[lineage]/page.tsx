// app/lineages/[lineage]/page.tsx
// Route: /lineages/<key> -- the lineage's own page: sigil, invocation, a
// plain "what this tradition is," and the door into the fire with this
// lineage pre-chosen. Hidden and unknown keys 404 (isPublicLineageKey is the
// single source, shared with the selector).

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LINEAGES, isPublicLineageKey } from '@/lib/lineages';
import { LINEAGE_PAGE_CONTENT, LINEAGE_PAGE_KEYS } from '@/lib/lineageContent';
import LineageHome from './LineageHome';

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
  const l = LINEAGES[lineage];
  const content = LINEAGE_PAGE_CONTENT[lineage];
  return {
    title: `${l.label} — The Elder`,
    description: content?.description ?? l.invocation,
  };
}

export default async function LineagePage({
  params,
}: {
  params: Promise<{ lineage: string }>;
}) {
  const { lineage } = await params;
  if (!isPublicLineageKey(lineage)) notFound();
  return <LineageHome lineageKey={lineage} />;
}
