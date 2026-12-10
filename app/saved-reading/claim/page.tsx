import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { readingSaveEnabled } from '@/lib/privateReadingCrypto';
import { ClaimPrivateReading } from '@/app/components/PrivateReading';
import styles from '@/app/components/PrivateReading.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Confirm your reading', robots: { index: false, follow: false }, referrer: 'no-referrer' };
export default function Page() {
  if (!readingSaveEnabled()) notFound();
  return <main className={styles.shell}><ClaimPrivateReading /></main>;
}
