// app/fire-meditation/page.tsx
// Route: /fire-meditation -- the wordless room beside the Fireside Chat.

import { publicPageMetadata } from '../site-metadata';
import FireMeditation from '@/app/components/FireMeditation';

export const metadata = publicPageMetadata('/fire-meditation');

export default function FireMeditationPage() {
  return <FireMeditation />;
}
