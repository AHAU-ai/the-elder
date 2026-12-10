// lib/portalPulse.ts
//
// The door giving, felt in the hand. Before this, the first haptic moment of
// the crossing was the gust (lib/gustHaptics.ts) at 62% open -- nearly three
// seconds into a perfect hold. The visitor who puts a hand on the door and
// pushes felt nothing back until then. These are the two small answers the
// door now gives DURING the push:
//
//   crack  -- the stuck door's first yield (~8% open): one short, deep pulse.
//             The same moment drives the visible shudder of the leaves and a
//             brightening of the seam (crackJolt, below), so the hand, the
//             eye and the ear all agree on what just happened.
//   settle -- the leaves swinging free (~36% open): one lighter pulse.
//
// What the platform allows, plainly: the Vibration API switches the motor on
// and off for stated durations, nothing more; iOS Safari has no vibrate, so
// there a single checkbox-switch tap stands in (the same path the gust uses).
// Never under prefers-reduced-motion, never while the tab is hidden, and the
// portal's own sound/buzz control silences it -- there is no separate
// switch, exactly like the gust. Pulses are instant: there is nothing to
// cancel, only thresholds to re-arm once the door has eased fully shut, so
// the next push is answered too.
//
// Pure module: no DOM, no audio, no timers. Unit-tested in
// lib/portalPulse.test.ts.

import { smoothstep } from './portalCrossing';

/** Progress at which the door first yields. Matches doorFrame(): the leaves
 *  start to swing at 0.06, so by 0.08 the crack is visible when it is felt. */
export const CRACK_AT = 0.08;
/** Progress at which the leaves are clearly swinging (the door's own weight
 *  has taken over the push). */
export const SETTLE_AT = 0.36;

/** Vibration patterns (ms, on-durations only). Knocks, not buzzes: the gust
 *  owns the sustained vibration later in the crossing. */
export const CRACK_PATTERN: readonly number[] = [30];
export const SETTLE_PATTERN: readonly number[] = [16];

export type HoldPulseId = 'crack' | 'settle';

export interface HoldPulse {
  id: HoldPulseId;
  /** Door progress (0..1) at which the pulse answers. */
  at: number;
  pattern: readonly number[];
}

export const HOLD_PULSES: readonly HoldPulse[] = [
  { id: 'crack', at: CRACK_AT, pattern: CRACK_PATTERN },
  { id: 'settle', at: SETTLE_AT, pattern: SETTLE_PATTERN },
];

/** The subset of door modes (lib/portalCrossing.ts) this module reads. */
export type PulseMode = 'idle' | 'pushing' | 'auto' | 'receding' | 'crossed';

/** The pulse newly owed at this progress, or null. Only a door that is
 *  actively opening answers the hand; a door easing shut or standing still
 *  stays silent. The caller keeps the fired set and marks what it played. */
export function duePulse(p: number, mode: PulseMode, fired: ReadonlySet<HoldPulseId>): HoldPulse | null {
  if (mode !== 'pushing' && mode !== 'auto') return null;
  for (const pulse of HOLD_PULSES) {
    if (p >= pulse.at && !fired.has(pulse.id)) return pulse;
  }
  return null;
}

/** Below this the door is effectively shut: thresholds re-arm so the next
 *  push is felt again. */
export const REARM_BELOW = 0.02;
export function shouldRearm(p: number): boolean {
  return p < REARM_BELOW;
}

/** The visible shudder that goes with the crack: up fast, gone within a
 *  third of a second. Drives the leaf jolt and the seam's brightening. */
export const CRACK_JOLT_MS = 340;
export function crackJolt(sinceMs: number): number {
  if (sinceMs < 0 || sinceMs > CRACK_JOLT_MS) return 0;
  return smoothstep(0, 40, sinceMs) * (1 - smoothstep(60, CRACK_JOLT_MS, sinceMs));
}
