import MythicJournal from '@/app/components/MythicJournal';
import { connection } from 'next/server';
import { yourWorldEnabled } from '@/lib/yourWorld/config';

export default async function JournalPage() {
  await connection();
  return <MythicJournal showWorld={yourWorldEnabled()} />;
}
