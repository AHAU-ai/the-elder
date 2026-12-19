import HomePageClient from './HomePageClient';
import { publicPageMetadata } from './site-metadata';

export const metadata = publicPageMetadata('/');

export default function HomePage() {
  return <HomePageClient />;
}
