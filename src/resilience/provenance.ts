/**
 * provenance.ts — The Reading Provenance Triple
 *
 * Authorization metadata treatment: Voice authorization state (authorized,
 * provisional, withheld) is recorded in the ledger and stored in internal
 * provenanceMetadata for lineage-holder visibility, but is NEVER surfaced
 * in the seeker-facing readingProvenance or renderProvenanceBlock. Seekers
 * see identical provenance regardless of a voice's authorization status.
 * The bearer signature (if any) is an operational fact, not a seeker-facing
 * claim. This makes authorization a striving-toward upstream concern, not
 * a constraint on usability or a seeker-visible distinction.
 *
 * Addresses Territory 2 (substrate) + the citation-washing critique (v2).
 * Every Reading is stamped with three versions:
 *   - corpusVersion   : which corpus snapshot grounded it
 *   - modelVersion    : which foundation model generated it
 *   - contractVersion : which generation-contract (prompt) shaped it
 *
 * Internally always; visibly on export. Any reported bad output is then traceable
 * to an EXACT configuration. Any model migration or corpus re-ingestion becomes a
 * versioned event with a diff — not a silent drift.
 *
 * The user-facing provenance line proves SOURCING, never SANCTION (v2 correction).
 */

import { createHash } from 'crypto';
import { PRIMARY_MODEL } from '@/lib/model.config';
import { LINEAGES } from '@/lib/lineages';
import { CEILING_PROTOCOL, PROMPT_STRUCTURE_VERSION, MYTHOPOETIC_GROUNDING } from '@/lib/system-prompt-builder';
import { narrativeContractMaterial } from '@/lib/narrativeForm';
import { DT1_CONTRACT_TEXT as DT1_CONTRACT_HASH_INPUT } from '@/lib/dt1-directional-transformation';
import { psychopompLayer } from '@/lib/psychopompLayer';
import { figureContinuityContractMaterial } from '@/lib/figureContinuityClause';
import { mythFirstContractMaterial } from '@/lib/mythFirst';

// Contract hash: derived from the actual content that shapes model behavior --
// per-lineage overlays (forbiddenMoves, voiceInstruction, the four axes) plus
// the shared ceiling protocol. Computed once per cold start, so it's free at
// request time and changes automatically whenever either source changes --
// no manual version bump to forget. This is what would have caught tonight's
// CROSS-03 forbiddenMoves edit landing without a contractVersion bump.
//
// psychopompLayer added when lib/system-prompt-builder.ts started actually
// merging psychopompForbidden into the prompt (previously wired nowhere --
// see that file's own comment at the merge site). Before that wiring,
// psychopompLayer content was inert data and its exclusion here was
// harmless; now it shapes model behavior like everything else on this list,
// so an edit to it must move the contract version the same way an edit to
// LINEAGES does.
const CONTRACT_HASH = createHash('sha256')
  .update(
    JSON.stringify(LINEAGES) +
    JSON.stringify(psychopompLayer) +
    CEILING_PROTOCOL +
    MYTHOPOETIC_GROUNDING +
    PROMPT_STRUCTURE_VERSION +
    narrativeContractMaterial() + // NARRATIVE-01: floor, law, registers, tiers
    DT1_CONTRACT_HASH_INPUT + // DT-1: normalized rule text (R1-R5 + §3.1 + §3.2)
    figureContinuityContractMaterial() + // Figure Continuity clause: '' while the flag is dark, so the hash is unchanged
    mythFirstContractMaterial() // Myth-first arc and clauses: '' while the flag is dark, so the hash is unchanged
  )
  .digest('hex')
  .slice(0, 12);

export interface ProvenanceTriple {
  corpusVersion: string; // e.g. "popol-wuj-vjs-2026.07.01"
  modelVersion: string; // e.g. "claude-opus-4-8"
  contractVersion: string; // e.g. "ojer-tzij-contract-v1.3"
}

export interface RetrievedPassage {
  passageId: string;
  section: string; // human label, e.g. "Part IV — The Dawn"
  source: string; // e.g. "Stanzione, Popol Wuj (Ximénez 1701–1703)"
  /** C3: the passage's own text, present only when lib/corpusDisplayRights.ts
   *  marks this source cleared for reader-facing display. Set server-side at
   *  response time; the client can never receive text the owner has not
   *  cleared. Absent everywhere else, including all of today's voices. */
  text?: string;
}

export interface ReadingProvenance extends ProvenanceTriple {
  passages: RetrievedPassage[];
  voiceKey: string; // e.g. "ojer_tzij"
  generatedAt: string; // ISO 8601
  /**
   * Figure Continuity: true when this reading built on a confirmed pairing whose
   * counterpart is the model's own recollection of its tradition ('model_report')
   * rather than a retrieved corpus passage. Set by the divine route from
   * assembleFigureContext's `usesModelReport`; absent for every other reading.
   */
  figureMappingModelReport?: boolean;
}

/** Read versions from environment / config at runtime. Centralized so one place changes. */
export function currentTriple(): ProvenanceTriple {
  return {
    corpusVersion: process.env.ELDER_CORPUS_VERSION ?? "unset",
    modelVersion: PRIMARY_MODEL,
    contractVersion: CONTRACT_HASH,
  };
}

/** Thrown when a Reading would otherwise ship with unverifiable provenance. */
export class ProvenanceError extends Error {}

/**
 * Fail-toward-silence guard. corpusVersion is the one field genuinely
 * external to this codebase (it tracks which corpus snapshot grounded the
 * reading) and so the one field that can still silently resolve to "unset"
 * if ELDER_CORPUS_VERSION is missing from the deployment environment.
 * modelVersion and contractVersion are now code-derived and can't drift the
 * same way -- checked anyway in case a future refactor reintroduces a
 * manual path.
 *
 * To make this soft (log + serve with flagged provenance) instead of a hard
 * block, replace the corpusVersion throw below with a logAnomaly call and
 * return a flagged-provenance triple instead of throwing.
 */
export function assertValidTriple(triple: ProvenanceTriple): void {
  if (!triple.corpusVersion || triple.corpusVersion === "unset") {
    throw new ProvenanceError(
      "ELDER_CORPUS_VERSION is not set. Refusing to serve a Reading whose " +
      "corpus provenance cannot be traced. Set ELDER_CORPUS_VERSION in the " +
      "deployment environment."
    );
  }
  if (!triple.modelVersion || triple.modelVersion === "unset") {
    throw new ProvenanceError("modelVersion failed to resolve. Refusing to serve.");
  }
  if (!triple.contractVersion || triple.contractVersion === "unset") {
    throw new ProvenanceError("contractVersion failed to resolve. Refusing to serve.");
  }
}

/**
 * Credit lines required by Vincent James Stanzione's permission letter of October 7, 2026 (section 4): wherever his
 * works are quoted, adapted or relied on in a public-facing form, he is credited by name in exactly this wording, unless
 * he approves different wording in writing. The translation line is for his Popol Wuj translation and interpretation;
 * the writings line is for his other writings. The year is a single constant so it changes in one place.
 */
export const STANZIONE_CREDIT_YEAR = '2026';
export const STANZIONE_TRANSLATION_CREDIT =
  `Popol Wuj translation and interpretation by Vincent James Stanzione, © ${STANZIONE_CREDIT_YEAR} Vincent James Stanzione. Used with permission.`;
export const STANZIONE_WRITINGS_CREDIT = 'From the writings of Vincent James Stanzione. Used with permission.';

/**
 * The credit lines owed for the passages a reading drew on, in a fixed order, one of each at most. A passage is his when
 * its source names him. It is one of his other writings (the letter's work (b)) when the source marks it as a teaching,
 * rumination, transcript or Notion writing, and otherwise it is his Popol Wuj translation and interpretation (work (a),
 * which includes the introduction and the layered renderings). Sources that do not name him owe nothing here.
 */
const STANZIONE_OTHER_WRITINGS = /teaching|ruminations?|transcript|notion/i;
export function stanzioneCredits(passages: RetrievedPassage[]): string[] {
  const his = passages.filter((x) => /stanzione/i.test(x.source));
  const credits: string[] = [];
  if (his.some((x) => !STANZIONE_OTHER_WRITINGS.test(x.source))) credits.push(STANZIONE_TRANSLATION_CREDIT);
  if (his.some((x) => STANZIONE_OTHER_WRITINGS.test(x.source))) credits.push(STANZIONE_WRITINGS_CREDIT);
  return credits;
}

/**
 * The user-facing provenance block. Two sentences. The second sentence is the
 * integrity of the entire product: it declares the reflection as the instrument's
 * own, never as lineage sanction.
 */
export function renderProvenanceBlock(p: ReadingProvenance): string {
  // Figure Continuity (spec G9): a pairing the seeker confirmed earlier whose
  // counterpart was never checked against an approved corpus passage is the
  // instrument's own recollection of its tradition. Say so in the same plain
  // register, whether or not this reading also drew on passages. Absent unless
  // the route sets figureMappingModelReport, so every other reading is unchanged.
  const pairingNote = p.figureMappingModelReport
    ? " The pairing it builds on is the instrument's own recollection of the tradition, not a retrieved passage."
    : "";
  if (p.passages.length === 0) {
    // Fail-toward-silence: if nothing grounded the reading, say so plainly
    // rather than implying a source that wasn't there. This is also what
    // every voice without a lineage-approved corpus gets today (all but
    // mekubal), and what mekubal gets when retrieval finds no relevant match
    // or the retrieval call itself fails/degrades -- see corpusRetrieval.ts.
    return (
      "⟡ This reading was not grounded in specific passages of the corpus. " +
      "Treat its language as reflection only, not as transmission." +
      pairingNote
    );
  }
  // p.passages is only ever non-empty when corpusRetrieval.ts's DB query
  // against retrievable_passage (approved + open + embedded rows only)
  // actually returned a match -- this is genuine retrieval, not the model
  // self-reporting a training-data recollection. Say so plainly; the prior
  // wording here unconditionally denied retrieval even when it happened.
  const sections = dedupe(p.passages.map((x) => x.section));
  const sectionList = humanList(sections);
  return (
    `⟡ This reading draws on ${sectionList}, retrieved from source text in the instrument's corpus. ` +
    `The reflection offered is the instrument's own; the passage itself is not.` +
    pairingNote +
    stanzioneCredits(p.passages).map((line) => ` ${line}`).join('')
  );
}

/**
 * The machine-readable stamp embedded in every exported/shared artifact.
 *
 * Had zero callers from when this was written until 2026-08-19 -- the
 * claim in the line above was true of the doc comment's intent, not the
 * shipped code. Now the single source of truth for all three actual call
 * sites: app/api/divine/route.ts's own API response (was a hand-duplicated,
 * incomplete near-copy of this shape until the same fix), the PNG a seeker
 * downloads or shares (lib/pngProvenance.ts embeds this as a tEXt chunk,
 * client-side, covering both signed-in and anonymous seekers alike -- the
 * one artifact everyone actually gets), and, for a signed-in seeker
 * specifically, the persisted share_card row behind a public /share/[id]
 * link (lib/shareLedger.ts, migrations/017_share_card_provenance.sql).
 */
export function provenanceMetadata(p: ReadingProvenance): Record<string, unknown> {
  return {
    corpus_version: p.corpusVersion,
    model_version: p.modelVersion,
    contract_version: p.contractVersion,
    voice: p.voiceKey,
    passage_ids: p.passages.map((x) => x.passageId),
    // C3: per-passage metadata for the seeker's source thread. `text` rides
    // along only when it was already cleared server-side (see RetrievedPassage);
    // this map never adds it, only carries what the route decided.
    passages: p.passages.map((x) => ({
      id: x.passageId,
      source: x.source,
      section: x.section,
      ...(x.text ? { text: x.text } : {}),
    })),
    generated_at: p.generatedAt,
  };
}

function dedupe<T>(arr: T[]): T[] {
  return Array.from(new Set(arr));
}

function shortSource(full: string): string {
  // "Stanzione, Popol Wuj (Ximénez 1701–1703)" -> "V. J. Stanzione"
  if (full.toLowerCase().includes("stanzione")) return "V. J. Stanzione";
  return full;
}

function humanList(items: string[]): string {
  if (items.length === 1) return `the ${items[0]}`;
  if (items.length === 2) return `the ${items[0]} and the ${items[1]}`;
  return `the ${items.slice(0, -1).join(", the ")}, and the ${items[items.length - 1]}`;
}
