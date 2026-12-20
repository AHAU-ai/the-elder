import { connection } from 'next/server';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { yourWorldEnabled } from '@/lib/yourWorld/config';
import { SESSION_COOKIE, verifySession } from '@/lib/auth';
import WorldRoom from './WorldRoom';
import s from './world.module.css';

export const metadata = { title: 'Your World | The Elder', robots: { index: false, follow: false } };

export default async function YourWorldPage() {
  await connection();
  if (!yourWorldEnabled()) notFound();
  const signedIn = verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  return (
    <main className={s.room} lang="en">
      <header className={s.intro}>
        <Link className={s.back} href="/journal">← Journal</Link>
        <p className={s.kicker}>A private room in The Elder</p>
        <h1>Your World</h1>
        <p>Some images return. What they mean is yours to decide.</p>
      </header>
      {signedIn ? <WorldRoom /> : <section className={s.panel} aria-label="Sign in">
        <p>Sign in to see your private reading history.</p>
        <Link href="/membership">Go to sign-in</Link>
      </section>}
    </main>
  );
}
