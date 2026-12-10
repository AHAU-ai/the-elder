// lib/portalCopy.ts
//
// The words of the portal -- the cold room a cold visitor stands in before
// the door opens onto the fire.
//
// Three kinds of text live here and they are held to different standards,
// exactly as BreathGate already separates them:
//
//   1. NARRATION -- the Elder's own voice. The room no longer describes
//      itself ("Myth is a practice."); the Elder speaks first, one line
//      typed out and addressed to the visitor. Held to the same register
//      as lib/openingBridge.ts: no flattery, no chosen-one framing,
//      lineage-agnostic. Mechanically checked by
//      scripts/check-opening-register.mjs, which reads this file as text
//      (it does not import it) and fails the build on drift.
//
//   2. SAMPLE -- one rotating line of the Elder's reading voice under the
//      hold prompt, so a first-time visitor can see what is behind the
//      door before they open it. Reading voice, not the interface: the
//      same register guard scans these lines too.
//
//   3. AFFORDANCE -- interface labels ("hold to open"). Instruction here is
//      the interface speaking, like BreathGate's "BREATHE IN"; it is not the
//      Elder's voice and is not under the register guard.
//
// What is deliberately NOT here, and does not get added without real
// authorization + a Shalom review: any lineage-differentiated threshold
// imagery or greeting. The door is a plain door; the room is an ordinary
// room. Nothing in it belongs to a tradition.
//
// UI copy only. Never imported into the prompt layer.

/** The Elder speaks first: one line, typed out, addressed to the visitor. */
export const PORTAL_ROOM_LINES = [
  "I've been waiting. Sit.",
] as const;

/** Arrives as the door gives way -- the first thing the other side offers. */
export const PORTAL_CROSSING_LINE =
  'A fire to forge a mythic life.';

/** A taste of the reading voice, rotating under the hold prompt. Fragments
 *  of what a reading sounds like, never instructions to the visitor. */
export const PORTAL_SAMPLE_LINES = [
  'The story you keep living is asking to be read.',
  'What repeats in you is not a punishment. It is a pattern, waiting to be seen.',
  'You have carried this a long time. The fire does not hurry you.',
  'Every life holds a myth. Yours is already speaking.',
  'The wound and the gift are often the same door.',
] as const;

/** Interface labels. Not the Elder's voice; see the header note. */
export const PORTAL_AFFORDANCE = {
  hold: 'HOLD TO OPEN',
  holdSub: 'or tap once',
  doorLabel: 'Hold to open the door and step through, or tap once',
  skip: 'already know this place',
  bypass: 'go straight in',
  // The landing sound control (the interface speaking, not the Elder's voice).
  soundOn: 'sound on',
  soundOff: 'sound off',
  soundLocked: 'sound · touch to wake',
  bypassAlways: 'every visit',
} as const;
