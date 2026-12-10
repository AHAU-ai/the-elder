import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { readingKey } from '@/lib/privateReadingCrypto';
import { SavedPrivateReading } from '@/app/components/PrivateReading';
import styles from '@/app/components/PrivateReading.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Saved reading', robots: { index: false, follow: false }, referrer: 'no-referrer' };
export default function Page() {
  if (process.env.VERCEL_ENV === 'preview' || !readingKey() || !process.env.DATABASE_URL) notFound();
  return <main className={styles.shell}><SavedPrivateReading /></main>;
}
