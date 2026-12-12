/**
 * limitCrisis.ts — crisis first, for requests the IP daily limit would refuse.
 *
 * /api/divine checks the IP daily limit before the welfare result exists, so a
 * seeker at the cap who writes something in crisis used to get limit copy, not
 * 988 (docs/stripe-go-live.md, "Crisis first, IP-limit half"). The route now
 * calls this on a limited request, before it returns 429. A crisis result
 * returns the same crisis hard-block copy the rest of the route uses.
 *
 * Only a crisis-tier result matters here: distress and ordinary turns keep the
 * limit response. Pure apart from the injected judge; never throws. If the
 * judge fails, assessWelfare already falls back to the lexical floor, and a
 * crisis phrase the floor knows still wins.
 */
import { assessWelfare } from './welfareGate';
import type { ModelJudge, WelfareAssessment } from './welfareGate';

export async function limitedRequestCrisis(
  seekerMessage: string,
  judge?: ModelJudge,
): Promise<WelfareAssessment | null> {
  if (!seekerMessage || !seekerMessage.trim()) return null;
  try {
    const welfare = await assessWelfare(seekerMessage, judge);
    return welfare.surfaceResources && welfare.tier === 'crisis' ? welfare : null;
  } catch (err) {
    console.error('[divine/limit-crisis] welfare check failed:', err);
    return null;
  }
}
