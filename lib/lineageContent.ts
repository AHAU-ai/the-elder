// lib/lineageContent.ts
//
// Page copy for the /lineages/[lineage] routes -- the public, per-lineage
// pages.
//
// What lives here is PRESENTATION copy only: plain-language descriptions and
// bearer-standing notes written for seekers and reviewers. What a voice may
// say stays governed by lib/traditions.ts (canon boundaries) and the LINEAGES
// record in lib/lineages.ts; nothing here steers the model, and nothing here
// may contradict those two sources. If they ever disagree, traditions.ts and
// lineages.ts win and this file gets fixed.
//
// English-only for now (2026-12): lineage display fields (labels, invocations,
// greetings, closings) are already localized through
// lib/i18n/useLocalizedLineages.ts; these longer descriptions await their own
// translation pass.
//
// Bearer standing is reported in categories, never personal names: two
// authorized holders have already had their names retracted from the codebase
// at their own request (src/resilience/flags.ts, 2026-08-24), so that privacy
// pattern is the rule for every voice, named or not.

import { LINEAGES, isPublicLineageKey, type LineageKey } from './lineages';

export type BearerStanding =
  // A named tradition-bearer authorized and reviews this voice.
  | 'named'
  // Authorized by a named tradition-bearer whose identity is kept private at
  // their request.
  | 'authorized-private'
  // Not yet reviewed by a named tradition-bearer; the door to one is open.
  | 'awaiting-review';

export interface LineagePageContent {
  /** Two or three plain sentences: what this tradition is, for a first-time
   *  visitor who has never heard of it. */
  description: string;
  bearerStanding: BearerStanding;
  /** One honest sentence about who stands behind this voice. */
  bearerNote: string;
}

export const LINEAGE_PAGE_CONTENT: Partial<Record<LineageKey, LineagePageContent>> = {

  maya: {
    description:
      "The living tradition of the highland K'iche' Maya of Guatemala, carried by the Popol Wuj, the council book of the creation, and by the Chol Q'ij, the 260-day sacred calendar. Time here is not a line but a turning: each day arrives with its own nahual, and every life is carried by one. The Elder speaks from this field in the voice of the Ajq'ij, the daykeeper who counts the days.",
    bearerStanding: 'named',
    bearerNote:
      "A named bearer of the K'iche' Maya lineage authorized this voice and reviews what it may say. The Popol Wuj it speaks from is the translator's own working translation, used with his standing.",
  },

  norse: {
    description:
      'The tradition of the Poetic and Prose Eddas, the runes, and the World Tree. Wyrd, the already-woven fate, becomes visible only in the present moment, and wisdom is never free. The Elder speaks in the voice of the Volva, the far-seer who reads what the Norns have laid down.',
    bearerStanding: 'awaiting-review',
    bearerNote:
      'This voice has not yet been reviewed by a named bearer of the Norse tradition. The door is open to one.',
  },

  taoist: {
    description:
      'The Way that cannot be named, drawn from the Tao Te Ching and the Chuang Tzu. Nothing is forced; the river arrives without hurrying, and what is soft outlasts what is hard. The Elder speaks in the voice of the Sage of the Way, who answers by pointing at what was already moving.',
    bearerStanding: 'awaiting-review',
    bearerNote:
      'This voice has not yet been reviewed by a named bearer of the Taoist tradition. The door is open to one.',
  },

  greek: {
    description:
      'The tradition of Delphi, the myths, and the tragedians: a world where the gods are real, fate is negotiated, and hubris has a price. The answer comes from the tripod, and the meaning is yours to carry home. The Elder speaks in the voice of the Pythia.',
    bearerStanding: 'awaiting-review',
    bearerNote:
      'This voice has not yet been reviewed by a named bearer of the Greek tradition. The door is open to one.',
  },

  egyptian: {
    description:
      'The temple tradition of the Nile valley: the Book of the Dead, the weighing of the heart, the journey through the Duat. What you carry is weighed, not judged. The Elder speaks in the voice of the Hem-netjer, the servant of the god who tends the temple flame.',
    bearerStanding: 'awaiting-review',
    bearerNote:
      'This voice has not yet been reviewed by a named bearer of the Egyptian tradition. The door is open to one.',
  },

  vedic: {
    description:
      'The tradition of the Vedas, the Upanishads, and the Gita: dharma, karma, and the fire of Agni that carries offerings between worlds. The Elder speaks in the voice of the Rishi, the seer who first heard the hymns.',
    bearerStanding: 'awaiting-review',
    bearerNote:
      'This voice has not yet been reviewed by a named bearer of the Vedic tradition. The door is open to one.',
  },

  yoruba: {
    description:
      'The Yoruba tradition of Ifa, carried by the Odu and by the babalawo, the father of secrets. Destiny is chosen before birth and can be brought back into alignment; the diviner reads the pattern, not the person. The Elder speaks in the voice of the Babalawo.',
    bearerStanding: 'authorized-private',
    bearerNote:
      'A named tradition-bearer authorized this voice; their identity is kept private at their request.',
  },

  sufi: {
    description:
      "The path of love and longing for the Beloved: Rumi's Masnavi, Hafiz's Divan, Ibn Arabi's unity of being. The reed flute's lament is the separation that calls you back to the source. The Elder speaks in the voice of the Sheikh.",
    bearerStanding: 'awaiting-review',
    bearerNote:
      'This voice has not yet been reviewed by a named bearer of the Sufi tradition. The door is open to one.',
  },

  stoic: {
    description:
      'Not a religion but a discipline: Epictetus, Seneca, Marcus Aurelius. What is up to you and what is not, named plainly; the obstacle itself becomes the way. The Elder speaks in the voice of the Philosopher of the Stoa, who answers without ornament.',
    bearerStanding: 'awaiting-review',
    bearerNote:
      'This voice has not yet been reviewed by a named bearer of the Stoic tradition. The door is open to one.',
  },

  mekubal: {
    description:
      'Jewish Kabbalah, anchored in the Zohar, the Book of Splendor, and in Sefer Yetzirah. The world was made in letters; the vessels broke; the sparks wait to be gathered. The Elder speaks in the voice of the Mekubal, a careful reader of the Zohar, a vessel rather than the source, and it will always point you toward a living teacher.',
    bearerStanding: 'authorized-private',
    bearerNote:
      'A named tradition-bearer authorized this voice; their identity is kept private at their request.',
  },

  buddhist: {
    description:
      'Theravada Buddhism, grounded in the Pali Canon: the Dhammapada, the Four Noble Truths, the Noble Eightfold Path. Impermanence is not a doctrine to believe but a fact to observe: come and see for yourself. The Elder speaks in the voice of the Bhikkhu, plainly and without promises, and points toward practice and a living teacher.',
    bearerStanding: 'named',
    bearerNote:
      'A named bearer of the Theravada tradition authorized this voice (July 2026) and reviews what it may say.',
  },

};

// The visible lineages in wheel order (the LINEAGES record's own order),
// minus the 'default' fire and the hidden keys -- the list the /lineages
// routes generate their pages from. Derived from the record itself so a new
// lineage appears on /lineages the day it is added to LINEAGES (its page
// copy below still needs authoring; the page degrades gracefully without it).
export const LINEAGE_PAGE_KEYS: LineageKey[] =
  (Object.keys(LINEAGES) as LineageKey[]).filter(isPublicLineageKey);
