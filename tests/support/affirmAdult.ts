import { recordAdultAccess } from '../../lib/adultAccess';

// The test env supplies a synthetic ELDER_SESSION_SECRET. These fixtures use
// the same cookie handed to a browser, never a verification bypass.
export function withAdultCookie(other?: string): string {
  const value = recordAdultAccess(true).headers.get('set-cookie')?.split(';')[0];
  if (!value) throw new Error('Set a synthetic ELDER_SESSION_SECRET in the test fixture');
  return other ? `${other}; ${value}` : value;
}
