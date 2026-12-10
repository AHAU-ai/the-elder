import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ClaimPrivateReading, KeepPrivateReading, SavedPrivateReading, SAMPLE_READING } from '@/app/components/PrivateReading';
import styles from '@/app/components/PrivateReading.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Saved reading preview', robots: { index: false, follow: false }, referrer: 'no-referrer' };
export default async function Page({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  if (process.env.VERCEL_ENV !== 'preview' && process.env.NODE_ENV !== 'development') notFound();
  const { step } = await searchParams;
  return <main className={styles.shell}>
    <p className={styles.demo}>Preview only. This is a made-up reading and a mock inbox. Use any example.test address. No real email, account, or database is used.</p>
    {step === 'claim' ? <ClaimPrivateReading demo /> : step === 'saved' ? <SavedPrivateReading demo /> : <>
      <p className={styles.demo}>{SAMPLE_READING}</p>
      <KeepPrivateReading text={SAMPLE_READING} demo />
    </>}
  </main>;
}
