// The five curated first questions, shared by the threshold question phase
// (app/components/ThresholdQuestion.tsx) and the council's own "choose a
// question" toggle (app/components/CouncilTabs.tsx). Lives outside both so
// Threshold's chunk never pulls the lazy CouncilTabs chunk just for the
// key list.

import type { MessageKey } from './i18n/translate';

export type CouncilQuestion = { label: string; text: string };

export const COUNCIL_QUESTION_KEYS: Array<[MessageKey, MessageKey]> = [
  ['council.q1_label', 'council.q1_text'],
  ['council.q2_label', 'council.q2_text'],
  ['council.q3_label', 'council.q3_text'],
  ['council.q4_label', 'council.q4_text'],
  ['council.q5_label', 'council.q5_text'],
];
