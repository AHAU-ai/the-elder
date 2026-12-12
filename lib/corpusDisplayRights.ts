// lib/corpusDisplayRights.ts
//
// C3 (source thread): per-source DISPLAY clearance for retrieved corpus
// passages, decided by the corpus owner, source by source.
//
// Two different permissions, deliberately kept apart:
//   - RETRIEVAL approval (review_status + ceremonial_sensitivity in the
//     corpus build gate) lets a passage GROUND a reading.
//   - DISPLAY clearance (this file) lets a passage's TEXT be shown to a
//     seeker. Retrieval approval is not display approval: culturally
//     restricted or copyrighted material may ground a telling without
//     being quotable reader-facing.
//
// Every source is metadata-only (source + section) until it is listed
// here. The default is an empty list: nothing shows passage text until
// the owner marks that source cleared. Match is on the exact `source`
// string stored in retrievable_passage (e.g. "Stanzione, Popol Wuj
// (Ximénez 1701–1703)").

const CLEARED_FOR_DISPLAY: readonly string[] = [];

export function passageDisplayCleared(source: string): boolean {
  return CLEARED_FOR_DISPLAY.includes(source);
}
