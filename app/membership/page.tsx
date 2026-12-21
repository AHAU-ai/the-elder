import { publicPageMetadata } from '../site-metadata';
import MembershipClient from './MembershipClient';
import { isCheckoutEnabled, missingBillingEnv, priceIdForPlan } from '@/config/billing';

export const metadata = publicPageMetadata('/membership');

export const dynamic = 'force-dynamic';

export default async function MembershipPage({ searchParams }: { searchParams: Promise<{ authError?: string }> }) {
  const ready = isCheckoutEnabled() && missingBillingEnv().length === 0 &&
    !!priceIdForPlan('kept', 'month') && !!priceIdForPlan('kept', 'year');
  return <MembershipClient checkoutEnabled={ready} expiredLink={(await searchParams).authError === '1'} />;
}
