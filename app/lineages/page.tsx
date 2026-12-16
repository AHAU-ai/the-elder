// app/lineages/page.tsx
// Route: /lineages -- the wheel, as a real page. Every public lineage gets
// its own URL from here; the reading itself still happens at the fire (/),
// unchanged.

import type { Metadata } from 'next';
import LineageIndex from './LineageIndex';

export const metadata: Metadata = {
  title: 'The Lineages — The Elder',
  description:
    'Twelve traditions keep their own fires here. Choose a lineage to meet its page, its sources, and its teacher.',
};

export default function LineagesPage() {
  return <LineageIndex />;
}
