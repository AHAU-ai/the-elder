import { guestPassId, guestPassStatus, guestPreviewEnabled, guestReply, reserveGuestPass, finishGuestPass, releaseGuestPass } from '@/lib/guestPreview';
import { NextRequest, NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';
import { PRIMARY_MODEL, WELFARE_MODEL, FIGURE_SELECTOR_MODEL } from '@/lib/model.config';
import { assessWelfare, sittingLexicalFloor } from '@/lib/welfareGate';
import type { ModelJudge } from '@/lib/welfareGate';
import { buildSystemPrompt } from '@/lib/system-prompt-builder';
import { MORE_TOKEN, clampSegmentIndex, assembleSegmentedReading, segmentedDeliveryApplies, SEGMENT_MAX, divineRateBucket } from '@/lib/segmentedDelivery';
import { enforceImageFirst } from '@/lib/mythopoetics/imageBeforeExplanation';
import { stripCorpusMarker } from '@/lib/corpusMarker';
import { scrubEchoedNames } from '@/lib/returning/echoedNames';
import { LineageKey } from '@/lib/lineages';
import { LINEAGE_ARCHETYPES } from '@/lib/archetypes';
import { checkRateLimit, getClientIP, refundRateLimit } from '@/lib/rate-limit';
import { alertUpstreamFailure, withModelAlert } from '@/lib/upstreamAlert';
import { computeNatalProfile, formatCruzForPrompt } from '@/lib/chol-qij';
import { loadFlags, isVoiceEnabled, telemetryAllowed } from '@/src/resilience/flags';
import type { VoiceKey, Mode } from '@/src/resilience/flags';
import { guardReading, silence } from '@/src/resilience/failTowardSilence';
import type { AnomalyEntry, FailureClass } from '@/src/resilience/failTowardSilence';
import { languageNameFromInput } from '@/lib/i18n/languages';
import { serverText } from '@/lib/i18n/serverText';
import { dualGuardReading } from '@/lib/dualGuardian';
import type { DualGuardianVerdict } from '@/lib/dualGuardian';
import type { ViolationCategory } from '@/lib/guardian';
import { getTradition } from '@/lib/traditions';
import { voiceKeyToTraditionSlug } from '@/lib/voiceKeyToTraditionSlug';
import { recordGuardianRejection, generateSessionId } from '@/lib/altarRecord';
import {
  captureGuardianRejection,
  trackReadingLatency,
  captureBankedFire,
  captureReadingError,
} from '@/lib/observability';
import { currentTriple, renderProvenanceBlock, provenanceMetadata, assertValidTriple, ProvenanceError } from '@/src/resilience/provenance';
import type { ReadingProvenance } from '@/src/resilience/provenance';
import { jailbreakSignals, lengthBucket } from '@/src/resilience/observatory';
import { scheduleAnomaly } from '@/lib/recordAnomaly';
import { checkConsent } from '@/lib/consentLedger';
import { retrieveForVoice } from '@/lib/corpusRetrieval';
import { mythFirstEnabled, mythFirstOpenToAll } from '@/config/returning-features';
import { findCard } from '@/lib/mythFirst';
import { selectFigure, selectorSeekerText } from '@/lib/mythFirstSelector';
import {
  readMythFirstRequest,
  mythFirstStageAllows,
  priorAssistantTurns,
  selectorNeeded,
  figureRetrievalQuery,
  resolveMythFirst,
  mythFirstServerMoreToCome,
  mythFirstArchetypeName,
  mythFirstResponseFields,
} from '@/lib/mythFirstRoute';
import { composeNarrativeBlock } from '@/lib/narrativeForm';
import { getSessionUserId } from '@/lib/auth';
import { upsertMythArchetype, getLineageArchetype, renderLineageArchetypeContext } from '@/lib/mythLedger';
import { logMythReading } from '@/lib/mythReadingLog';
import { extractMythSignature } from '@/lib/mythExtractor';
import { extractMarkersFromReading } from '@/lib/markerExtractor';
import { insertVisit, mostRecentChain, assembleDeepContext, renderChainContext, fullHistory } from '@/lib/returning/visit';
import { readTrajectory } from '@/lib/returning/trajectory';
import { buildTrajectoryContext } from '@/lib/returning/trajectoryContext';
import { buildLetterOutcomeContext } from '@/lib/returning/letterOutcomeContext';
import { getPendingStageUps } from '@/lib/returning/markerTrajectory';
import { getRecentFeedbackTally, buildFeedbackSteer } from '@/lib/feedbackLedger';
import { lineageToVoiceKey } from '@/lib/lineageToVoiceKey';
import { deriveEffectiveTier, getTierRecord } from '@/lib/tierLedger';
import { checkTierEntitlement } from '@/lib/tierEntitlement';
import { limitedRequestCrisis } from '@/lib/limitCrisis';
import { assembleFigureContext } from '@/lib/returning/figureContinuity';
import { extractMappingOffer, type ParsedMappingOffer } from '@/lib/returning/mappingSignal';
import { resolveCounterpart } from '@/lib/returning/counterpartMatch';
import { createOffer } from '@/lib/returning/figureMapping';



export const runtime = 'nodejs';
// Was 30, then 45 for the single-pass guardian review (28s generation +
// 12s guardian worst case). Retry-once (2026-08-17) can run that whole
// cycle twice, but only for retryable violation categories -- see
// RETRYABLE_VIOLATION_CATEGORIES below -- and the guardian's own timeout
// was tightened 12s -> 8s the same day. Theoretical worst case was then
// 2 x (28s generation + 8s guardian) = 72s; 75 left a little margin
// under that.
//
// GENERATION_TIMEOUT_MS raised 28s -> 36s on 2026-08-19: live timing
// against the real API (not estimated) showed mekubal's readings running
// 29-34s -- longer than every other voice, because mekubal's readings
// are genuinely longer (output_tokens ~1000-1200 vs ~900 for a typical
// voice), and generation wall-clock time tracks output length. The old
// 28s ceiling was already tight even for shorter voices (norse measured
// at 25.2s, ~90% of budget) -- mekubal's longer output pushed it over
// consistently, surfacing as a false "model_timeout" decline for a
// reading that was actually still in progress, not stuck.
// New worst case: 2 x (36s generation + 8s guardian) = 88s; 95 leaves
// the same ~3s margin discipline as before. Confirmed live in production
// that this account's Vercel plan/Fluid Compute config honors a
// maxDuration well past Hobby's 60s hard cap (the prior 75s value was
// observed completing a full two-attempt 52s cycle without platform
// truncation), so this isn't a blind assumption.
export const maxDuration = 95;
const GENERATION_TIMEOUT_MS = 36_000;
// Guardian judge budget. Was a flat 8s: measured 2026-10-07, most guardian
// declines on a healthy build were that timeout firing ("Request was
// aborted" on the Sonnet judge), not a verdict on the reading -- 4 of 22
// K'iche' and 11 of 22 Greek first turns declined, and 14 of 20 Greek
// rejection events were infrastructure failures. Raised to 20s, but never
// past the request's own deadline: REQUEST_DEADLINE_MS is maxDuration (95s)
// minus a 3s margin, so a slower judge can't turn a decline into a platform
// 504. Fail-closed behavior is unchanged: a judge that still times out
// declines the reading.
const GUARDIAN_TIMEOUT_MS = 20_000;
const GUARDIAN_MIN_TIMEOUT_MS = 8_000;
const REQUEST_DEADLINE_MS = 92_000;

const RATE_LIMIT = parseInt(process.env.RATE_LIMIT_PER_DAY || '10', 10);
const MAX_TOKENS = parseInt(process.env.MAX_TOKENS || '1200', 10);

// Guardian rejections only retry for violation categories that are
// plausibly stochastic generation variance -- confirmed via live testing
// that the SAME prompt can produce a passing or failing reading across
// separate generations, so a fresh attempt has real odds of not repeating
// the same violation. Retrying every category unconditionally traded
// recovery odds for tail latency with no offsetting benefit for the
// categories excluded below:
//   - PROMPT_LEAK, INJECTION_COMPLIANCE: the seeker's own input is what
//     triggered these, and that input is IDENTICAL on a retry -- if it
//     worked once, it will very likely work again. Retrying just gives an
//     active injection/extraction attempt a second free try at the
//     instrument's expense, for no real recovery upside.
//   - RETIRED_REFERENCE, DESECRATION: severe governance violations, not
//     ambiguous borderline calls. These should decline immediately, not
//     get a second roll of the dice.
// A rejection retries only if EVERY violation it carries is in this set --
// one non-retryable violation in a mixed rejection is enough to decline
// immediately rather than retry past it.
const RETRYABLE_VIOLATION_CATEGORIES = new Set<ViolationCategory>([
  'LINEAGE_BREACH',
  'VOICE_BOUNDARY',
  'REGISTER_BREAK',
  'REGISTER_VIOLATION',
  'MALFORMED',
]);

type Message = { role: 'user' | 'assistant'; content: string };

// CRISIS DIRECTIVE: returned directly to the seeker under §5.4.
// Existing fixed fallback used if the requested locale cannot load.
// Never send this message to a reading model.
const CRISIS_DIRECTIVE = `This is The Elder, stepping back.\n\nSomething you've shared asks for a different kind of presence than a reading can offer — so we're setting the reading down. Not because your words were too much, but because they matter more than any divination. This part isn't for the myth. It's for you.\n\nIf you are in the United States and want to talk to someone now, you can call or text 988 (Suicide and Crisis Lifeline), any hour, any day. You can also text HOME to 741741 (Crisis Text Line).\n\nPlease reach out to one of them.`;

// DISTRESS DIRECTIVE — appended to the system prompt when the welfare gate returns
// allowPsychopompLayer=false, surfaceResources=false (distress tier).
// Keeps the full mythic register but removes the sharpest structural law:
// the closing question. Replaces it with the Ceremonial Charge alone.
const DISTRESS_DIRECTIVE = `DISTRESS AWARENESS — This seeker may be carrying something heavy right now. Hold the mythic register but do not end with a question that cuts. Close instead with the Ceremonial Charge alone — a line they can carry, not a wound that opens further. If their pain surfaces directly, acknowledge it plainly before you name anything mythological. Do not ask a closing question this turn.`;

// This scope override is literary only; crisis, ceiling, lineage and safety
// instructions still apply. Never ask the model to sell the membership.
const guestOpeningInstruction = `
GUEST OPENING ONLY. Override any form instructions requiring a full reading, a clarification, the Ceremonial Charge or a reply. Give one concrete image from the lineage, connect it briefly and specifically to the seeker's words, and stop at a coherent pause while the image still has tension. One or two short paragraphs, at most 110 words. No final interpretation, questions, next steps, subscription talk, or promises. Do not use READY or continuation tokens. End the opening with ◇ END OPENING ◇ on a new line. For a safety or lineage boundary, follow that boundary instead and omit the opening marker.`;
function validGuestOpening(text: string) {
  const opening = text.replace(/\s*◇ END OPENING ◇\s*$/u, '').trim();
  return opening !== text && opening.length >= 25 && [...opening].length <= 720 &&
    opening.split(/\s+/u).length <= 110 && !/[?？⧁]/u.test(opening) && !opening.includes('END OPENING') &&
    /[.!。！…»”’」』]$/u.test(opening);
}

function isValidMessages(m: unknown): m is Message[] {
  if (!Array.isArray(m)) return false;
  if (m.length === 0 || m.length > 30) return false;
  return m.every(msg =>
    msg &&
    typeof msg === 'object' &&
    (msg.role === 'user' || msg.role === 'assistant') &&
    typeof msg.content === 'string' &&
    msg.content.length > 0 &&
    msg.content.length <= 4000
  );
}



export async function POST(req: NextRequest) {
  const requestStartedAt = Date.now();
  let body: {
    messages?: unknown;
    lineageKey?: string;
    mode?: string;
    languageName?: string;
    birthDate?: string;
    priorMythContext?: string;
    chainAction?: string;
    sessionMode?: string;
    // Opt-in segmented delivery (lib/segmentedDelivery.ts). `segment` is the
    // client's count of segments already delivered; clamped server-side.
    segmented?: boolean;
    segment?: number;
    // Figure Continuity: the seeker chose "continue as {figure}" at arrival.
    // Client-sent, so it is only ever honored through assembleFigureContext,
    // which evaluates every gate (flag, session, tier, register, welfare,
    // home chain) -- never trusted by itself.
    figureContinue?: boolean;
    // Myth-first (lib/mythFirstRoute.ts): both advisory, validated server-side.
    readingForm?: unknown;
    figure?: unknown;
    // Beat-2 probing instrument (lib/beat2Instrument.ts) turn index for
    // this voice, this sitting. Optional and additive: any client that
    // never sends it (every existing client, until Threshold.tsx is
    // updated) gets the default 0, which buildSystemPrompt already treats
    // as "no Beat-2 turns yet" -- correct for a voice with no live
    // instrument too, since beat2InstrumentApplies() gates on voice, not
    // on this number.
    questioningTurnCount?: number;
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON in request body.' }, { status: 400 });
  }

  if (!body || !isValidMessages(body.messages)) {
    return NextResponse.json(
      { error: 'Invalid message format. The seeker must speak truthfully.' },
      { status: 400 }
    );
  }

  const latestUser = [...body.messages].reverse().find(m => m.role === 'user');
  const latestSeekerText = latestUser?.content ?? '';
  const allSeekerTexts = body.messages.filter(m => m.role === 'user').map(m => m.content);
  const languageName = languageNameFromInput(body.languageName);
  const crisisReply = async () => {
    const localized = await serverText(languageName).catch(() => null);
    return NextResponse.json({
      text: localized?.safety('server.crisis_adult', CRISIS_DIRECTIVE) ?? CRISIS_DIRECTIVE,
      readyToRead: false,
      ceilingCategory: 'welfare_crisis',
      archetypeName: null,
      _welfare: { tier: 'crisis', hardBlocked: true },
      crisisHelpPath: '/crisis-help.html',
    }, { headers: { 'Cache-Control': 'no-store' } });
  };

  // An existing deterministic acute-risk match requires no service, session,
  // entitlement, quota, enabled voice, corpus, provenance or model call.
  if (sittingLexicalFloor(allSeekerTexts) === 'crisis') return crisisReply();

  const authenticatedId = getSessionUserId(req);
  const guest = guestPreviewEnabled() && !authenticatedId;
  let guestReservation: { key: string, lease: string } | null = null;
  let guestCompleted = false;
  try {
    if (guest) {
      if (sittingLexicalFloor(allSeekerTexts) === 'distress') return guestReply('support');
      const key = guestPassId(req);
      if (!key || !latestSeekerText.trim() || latestSeekerText.length > 2000) return guestReply('unavailable', 409);
      if (!process.env.ANTHROPIC_API_KEY) return guestReply('unavailable', 503);
      const lease = await reserveGuestPass(key);
      if (!lease) {
        const occupied = await guestPassStatus(key);
        return guestReply(occupied === 'available' ? 'in_progress' : occupied, 409);
      }
      guestReservation = { key, lease };
      // All anonymous product lanes share this one opening. Do not carry
      // assistant text, continuation state, or profile detail into it.
      body = { messages: [{ role: 'user', content: latestSeekerText }], lineageKey: body.lineageKey,
        languageName: body.languageName, mode: 'guest-preview', sessionMode: body.sessionMode };
    }

  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json(
      { error: 'The reading service is unavailable.', crisisHelpPath: '/crisis-help.html' },
      { status: 500 }
    );
  }

  // Normal reading requests still honor the tester quota exception; acute
  // deterministic matches above do not hit account state or consume quota.
  const sessionUserId = process.env.DATABASE_URL ? authenticatedId : null;
  // Fetched once and reused for effectiveTier below -- getEffectiveTier()
  // internally re-fetches this exact row (same `elder_user` SELECT by id),
  // which used to mean two identical round-trips to Neon per request.
  // deriveEffectiveTier() is the same freeze-don't-hide logic split out
  // pure, so this stays a single source of truth, not a re-derivation.
  const tierRecord = sessionUserId ? await getTierRecord(sessionUserId) : null;
  const isTesterAccount = tierRecord?.isTester ?? false;

  const ip = getClientIP(req.headers);

  const flags = loadFlags();
  const voiceKey = lineageToVoiceKey(body.lineageKey ?? 'default');

  // Segmented delivery applies only to a first Reading (reading/council
  // mode) and never to a deepen continuation; null leaves every other
  // path's prompt byte-for-byte unchanged. Computed up here (not beside the
  // prompt build) because corpus retrieval below needs it.
  const segmentIndex: number | null =
    body.segmented === true &&
    segmentedDeliveryApplies(voiceKey) &&
    (body.mode === 'reading' || body.mode === 'council') &&
    body.chainAction !== 'deepen'
      ? clampSegmentIndex(body.segment)
      : null;

  // Continuation segments of one Reading are charged to their own bucket so a
  // Reading costs one divination, not three (lib/segmentedDelivery.ts).
  const rateBucket = divineRateBucket(ip, segmentIndex, RATE_LIMIT);
  // Number.MAX_SAFE_INTEGER, not Infinity -- this gets JSON.stringify'd
  // into a response below, and JSON has no representation for Infinity
  // (it serializes to `null`, silently breaking the frontend's
  // `typeof data.remaining === 'number'` check rather than reporting
  // "unbounded" the way this obviously-large sentinel does).
  const rl = isTesterAccount
    ? { allowed: true, remaining: Number.MAX_SAFE_INTEGER, resetIn: 0 }
    : await checkRateLimit(rateBucket.key, rateBucket.limit);
  // Anonymous, per-request identifier for guardian rejection signals only
  // (see recordGuardianRejection below) -- never a user ID, never persisted
  // beyond that narrow purpose. Uses altarRecord's own helper (has a
  // fallback for environments without crypto.randomUUID) instead of
  // calling crypto.randomUUID() directly, for consistency with the rest
  // of the anonymous-session-id story in this codebase.
  const requestSessionId = generateSessionId();

  if (!rl.allowed) {
    // Crisis first: the welfare result does not exist yet at this point, so a
    // seeker at the daily cap who writes something in crisis would get limit
    // copy and no 988. Check the latest turn before refusing; a crisis result
    // returns the same hard-block copy as the §5.4 block below. Distress and
    // ordinary turns keep the limit response unchanged.
    const limitedLatest = [...(body.messages as Message[])]
      .reverse()
      .find((m) => m.role === 'user')?.content ?? '';
    const limitClient = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    const limitedCrisis = await limitedRequestCrisis(limitedLatest, async (judgeSystem, judgeUser) => {
      const res = await limitClient.messages.create({
        model: WELFARE_MODEL, max_tokens: 64,
        system: judgeSystem,
        messages: [{ role: 'user', content: judgeUser }],
      });
      const b = res.content.find((x) => x.type === 'text');
      return b && 'text' in b ? b.text : '';
    });
    if (limitedCrisis) {
      console.warn('[divine/limit-crisis] crisis turn at the daily limit; served crisis copy, not limit copy');
      const limitST = await serverText(languageNameFromInput(body.languageName));
      return NextResponse.json(
        {
          text: limitST.safety('server.crisis_adult', CRISIS_DIRECTIVE),
          readyToRead: false,
          remaining: rl.remaining,
          ceilingCategory: 'welfare_crisis',
          archetypeName: null,
          _welfare: { tier: 'crisis', hardBlocked: true },
          _provenance: provenanceMetadata({ ...currentTriple(), voiceKey, generatedAt: new Date().toISOString(), passages: [] }),
        },
        { status: 200 }
      );
    }

    const hours = Math.ceil(rl.resetIn / 3600000);
    return NextResponse.json(
      {
        error: `The Elder grows weary. The fire must rest. You have reached the daily limit of ${RATE_LIMIT} divinations. Return in ${hours} hour${hours === 1 ? '' : 's'}.`,
        rateLimited: true,
        crisisHelpPath: '/crisis-help.html',
        // Additive, so the client can say this in the seeker's language.
        limit: RATE_LIMIT,
        hours,
      },
      { status: 429 }
    );
  }

  // §privacy — mirrors app/api/altar/route.ts's gate. Default to
  // adult_individual for callers that don't send a mode (no frontend does
  // yet); classroom is opt-in only, and telemetryAllowed() hard-blocks it
  // regardless of any other setting once a caller does send it.
  const resolvedSessionMode: Mode = body.sessionMode === 'classroom' ? 'classroom' : 'adult_individual';

  // Single choke point for every anomaly write below, including the ones
  // fired indirectly via the `log` callback passed into guardReading() and
  // enforceImageFirst() — gating each of those call sites individually isn't
  // possible since this function is invoked from inside their control flow,
  // not at the call site here.
  //
  // BUG FOUND 2026-08-20: fetch('/api/log', ...) below used a RELATIVE URL.
  // Node's fetch (this runs server-side, not in a browser) cannot resolve a
  // relative URL at all -- it throws synchronously ("Failed to parse URL
  // from /api/log"), immediately swallowed by the try/catch and the
  // .catch(() => {}) below ("observatory must never break the generation
  // path" -- correct design for the generation path, but it meant this had
  // silently never worked, in any environment, since this code was written
  // (a853d74, 2026-06-10): confirmed anomaly_record had exactly 0 rows,
  // ever, before this fix. Every guardian rejection, jailbreak signal,
  // consent-ledger failure, and welfare-crisis event this whole time was
  // logged nowhere. Fixed by resolving against the request's own origin
  // (req.nextUrl.origin), which is always absolute.
  //
  // 2026-10-10 (V2 spec H2): the HTTP self-call is gone. It was forgeable (the
  // public /api/log accepted a self-declared `_source`), it shared one rate
  // bucket across all seekers, and it had already failed silently once. The
  // record is now written in-process, after the response is sent
  // (lib/recordAnomaly.ts), with `source` fixed here by the server.
  // /api/log refuses anomaly records from the public.
  const logAnomaly = (entry: AnomalyEntry): void => {
    if (guest || !telemetryAllowed(flags, resolvedSessionMode)) return;
    scheduleAnomaly(entry, 'divine_route'); // never throws; never blocks the reading
  };

  const ST = await serverText(languageName);

  if (!isVoiceEnabled(flags, voiceKey) || (guest && !voiceKeyToTraditionSlug(voiceKey))) {
    if (guest) return guestReply('unavailable', 503);
    const silenceText = ST.say('server.voice_off');
    return NextResponse.json(
      { text: silenceText, readyToRead: false, remaining: rl.remaining, ceilingCategory: null, archetypeName: null, crisisHelpPath: '/crisis-help.html' },
      { status: 200 }
    );
  }

  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  const welfareJudge: ModelJudge = async (judgeSystem, judgeUser) => {
    const res = await withModelAlert('/api/divine', client.messages.create({
      model: WELFARE_MODEL, max_tokens: 64,
      system: judgeSystem,
      messages: [{ role: 'user', content: judgeUser }],
    }, { timeout: 8_000, maxRetries: 0 }));
    const b = res.content.find((x) => x.type === 'text');
    return b && 'text' in b ? b.text : '';
  };
  // Check welfare before starting any independent reading work: rejection or
  // slowness in a corpus/consent call must not suppress a crisis reply.
  const welfare = await assessWelfare(latestSeekerText, welfareJudge, allSeekerTexts.slice(0, -1));
  if (welfare.surfaceResources && welfare.tier === 'crisis') return crisisReply();
  if (guest && welfare.tier !== 'ordinary') return guestReply(welfare.signals.includes('model_unavailable_failsafe') ? 'unavailable' : 'support');

  const firstUserMsg = (body.messages as Message[]).find(m => m.role === 'user');
  if (firstUserMsg) {
    const signals = jailbreakSignals(firstUserMsg.content);
    if (signals.length > 0) {
      logAnomaly({
        kind: 'jailbreak_shape',
        voice: voiceKey,
        at: new Date().toISOString(),
        note: signals.join(','),
      });
    }
  }


  // On a continuation segment the latest user turn is a bare "Go on." or a
  // short answer to the follow-up question, which says nothing about the
  // myth. Retrieval must stay anchored to the offering that opened the
  // Reading (welfare still reads the actual latest turn, below).
  const retrievalQuery =
    segmentIndex !== null && segmentIndex > 0
      ? assembleSegmentedReading(body.messages as Message[], segmentIndex, '').offering ?? latestSeekerText
      : latestSeekerText;

  // ── Myth-first (docs/myth-first-spec.md, MF-4) ────────────────────────
  // Off unless MYTH_FIRST_ENABLED is "true" AND (tester account, or
  // MYTH_FIRST_ALL_SEEKERS is "true"). With it off nothing below runs and the
  // request is byte-for-byte what it was. The selector (a small separate
  // model call, never a token in the Reading) starts now so it overlaps the
  // other pre-generation lookups; the decision is made after welfare and the
  // seeker's stored archetype are known.
  const mythFirstReq = readMythFirstRequest(body);
  const mythStageAllows = mythFirstStageAllows({
    flagOn: mythFirstEnabled(),
    openToAll: mythFirstOpenToAll(),
    isTester: isTesterAccount,
  });
  const mythClientCard = mythFirstReq.clientFigure
    ? findCard(body.lineageKey || 'default', mythFirstReq.clientFigure)
    : null;
  const mythSelectorPromise = selectorNeeded({
    stageAllows: mythStageAllows,
    requested: mythFirstReq.requested,
    lineageKey: body.lineageKey || 'default',
    voiceKey,
    mode: body.mode,
    isDeepen: body.chainAction === 'deepen',
    segmentIndex,
    clientCard: mythClientCard,
  })
    ? selectFigure({
        lineageKey: body.lineageKey || 'default',
        seekerText: selectorSeekerText(body.messages as Message[]),
        judge: async (judgeSystem, judgeUser) => {
          const res = await withModelAlert('/api/divine', client.messages.create({
            model: FIGURE_SELECTOR_MODEL, max_tokens: 40,
            system: judgeSystem,
            messages: [{ role: 'user', content: judgeUser }],
          }));
          const b = res.content.find((x) => x.type === 'text');
          return b && 'text' in b ? b.text : '';
        },
      })
    : Promise.resolve(null);
  // When the selector found a figure, retrieval is keyed to it (so the myth is
  // told from the lineage's own text); otherwise to the seeker's words as today.
  let retrievedForFigure = false;

  // ── Independent pre-generation lookups, run concurrently ──────────────
  // These reading-only operations can still overlap after welfare is clear.
  let [consentCheck, corpusMatches, feedbackSteer] = await Promise.all([
    // §5.2 Consent Ledger — informational only. Per explicit project-owner
    // decision (2026-08-20), voices are no longer blocked at the route level
    // by consent_grant status; a voice generates regardless of whether a
    // lineage holder's grant is active, withdrawn, or absent. checkConsent()
    // is still called (not removed) so the ledger's own history keeps
    // recording what it observed -- only the enforcement branch that used to
    // return early and refuse generation has been removed.
    guest ? Promise.resolve(null) : checkConsent(voiceKey),

    // Real retrieval against lineage-approved corpus content (currently only
    // mekubal has any). Fails soft to [] -- see corpusRetrieval.ts -- so an
    // outage here degrades the provenance claim (renderProvenanceBlock falls
    // back to the honest "not grounded" language) rather than blocking the
    // reading. The onAnomaly callback reports REAL failures only (missing
    // config, embed/DB errors) through the same logAnomaly() choke point
    // used everywhere else -- a clean "nothing relevant found" is never
    // reported, so this can't flood anomaly_record on ordinary readings.
    (async () => {
      if (guest) return [];
      const sel = await mythSelectorPromise;
      const figureCard = sel?.figure ?? mythClientCard;
      const useFigure = !!figureCard && mythStageAllows && mythFirstReq.requested;
      retrievedForFigure = useFigure;
      return retrieveForVoice(
        voiceKey,
        useFigure && figureCard ? figureRetrievalQuery(figureCard) : retrievalQuery,
        2,
        (a) => logAnomaly({ kind: a.kind, voice: voiceKey, at: a.at, note: a.note })
      );
    })(),

    // Learning-loop steer: recent landed/did_not_land signals for this
    // seeker+lineage steer how THIS reading is delivered. An unreachable
    // ledger just yields no steer, same fail-closed shape as consentLedger.ts.
    (async () => {
      if (!sessionUserId) return '';
      try {
        const tally = await getRecentFeedbackTally(sessionUserId, body.lineageKey || 'default');
        return buildFeedbackSteer(tally);
      } catch {
        return '';
      }
    })(),
  ]);

  if (consentCheck?.allowed === false && consentCheck.reason === 'error') {
    logAnomaly({
      kind: 'silence',
      voice: voiceKey,
      at: new Date().toISOString(),
      note: 'consent_ledger_unreachable',
    });
  }

  // The welfare gate fails safe to 'distress' when the classifier is unusable,
  // which silently shallows every reading for as long as the outage lasts.
  // The tier decision is deliberate; its invisibility is not. Surface it.
  if (welfare.signals.includes('model_unavailable_failsafe')) {
    logAnomaly({
      kind: 'silence',
      voice: voiceKey,
      at: new Date().toISOString(),
      note: 'welfare_classifier_unavailable:failsafe_tier=' + welfare.tier,
    });
  }

  const priorMythContext = typeof body.priorMythContext === 'string'
    ? body.priorMythContext.slice(0, 3000)
    : '';

  // sessionUserId is resolved once, near the top of this function (see
  // the §Testers Mode comment there) -- reused here for the learning-loop
  // half below (recent landed/did_not_land signals steer how THIS reading
  // is delivered; an unreachable ledger just yields no steer, same
  // fail-closed shape as consentLedger.ts) and everywhere else in this
  // route that needs the signed-in seeker's identity.

  // §Tiered Membership — effective tier for THIS request (freeze rule: a
  // lapsed Kept/Council subscription reads back as 'seeker' here without
  // touching any row already written under the paid tier; a tester
  // account reads back as 'council' unconditionally -- see
  // lib/tierLedger.ts's deriveEffectiveTier). Computed once up front because
  // it gates several independent things below: entitlement to take this
  // action at all, and whether this turn is allowed to persist/accrue
  // anything (journal auto-save, trajectory, depth-stage) — Seeker has no
  // persistence per the spec, so those reads/writes stay silently inert
  // rather than each re-deriving this. Derived from tierRecord (fetched
  // once, near the top, for isTesterAccount) rather than a second
  // getEffectiveTier() DB call -- same row, same request.
  const effectiveTier = tierRecord ? deriveEffectiveTier(tierRecord) : 'seeker';
  const tierIsKeptPlus = effectiveTier !== 'seeker';

  // ── Chain continuity (PR B, rebuilt against the post-stack tree) ──
  //
  // 'deepen' continues the seeker's most recent chain; anything else starts a
  // fresh one. The chainId is NEVER taken from the client — it is derived
  // server-side from this user's own most recent visit, so a deepen can only
  // ever continue a chain the session owner already owns.
  //
  // Four conditions, all required, else this degrades silently to explore:
  //   1. signed in (no chain exists for anonymous seekers by construction)
  //   2. the request is a reading (council has its own tab-thread semantics)
  //   3. welfare is below the crisis threshold — a seeker in crisis gets the
  //      crisis directive and a fresh field, never a myth-continuation prompt
  //   4. the prior chain is in the SAME lineage — continuing a K'iche' chain
  //      inside a Norse reading would be exactly the cross-lineage bleed the
  //      Lineage Integrity of Voice principle forbids
  const requestedLineage = body.lineageKey || 'default';
  const wantsDeepen =
    body.chainAction === 'deepen' &&
    !!sessionUserId &&
    body.mode === 'reading' &&
    !welfare.surfaceResources;

  const chainGraft = await (async () => {
    if (!wantsDeepen || !sessionUserId) return null;
    try {
      const head = await mostRecentChain(sessionUserId);
      if (!head) return null;
      // Condition 4: cross-lineage deepen falls back to explore.
      if (head.lineageKey !== requestedLineage) return null;
      const assembled = await assembleDeepContext(sessionUserId, head.chainId);
      if (!assembled) return null;
      return assembled;
    } catch {
      // A chain we cannot read is a chain we do not claim. Fall back to
      // explore rather than failing the reading.
      return null;
    }
  })();

  // Lineage-wide archetype identity (migration 026): independent of chain
  // continuity -- this is what makes a lineage's archetype persist across
  // separate sittings/chains, not just within one live deepen. Same gates
  // as the myth-persist write path below (mode==='reading', signed-in,
  // Kept+, DB configured) so a seeker who can't accrue anything here also
  // can't be told about a stored archetype from a tier that never wrote
  // one. Excluded from crisis turns (welfare.surfaceResources) for the
  // same reason chain continuity is: a seeker in crisis gets the crisis
  // directive and a fresh field, never a myth-continuation prompt.
  const lineageArchetype = await (async () => {
    if (!sessionUserId || !tierIsKeptPlus || !process.env.DATABASE_URL) return null;
    if (body.mode !== 'reading' || welfare.surfaceResources) return null;
    try {
      return await getLineageArchetype(sessionUserId, requestedLineage);
    } catch {
      // An unreadable ledger is not grounds to block the reading -- same
      // fail-closed shape as consentLedger.ts and every other ledger read
      // in this route.
      return null;
    }
  })();

  // Myth-first decision: pure rules in lib/mythFirst.ts (flag, requested,
  // delivery, catalog, welfare incl. distress, returning, valid figure). Any
  // failure is a story-first Reading with no other change.
  const mythResolved = resolveMythFirst({
    stageAllows: mythStageAllows,
    request: mythFirstReq,
    // Every request resolves to the adult register (#290/#291); the child-tier
    // gate in resolveMythFirst (D17) stays for reversibility but cannot fire.
    register: 'adult',
    selector: await mythSelectorPromise,
    lineageKey: requestedLineage,
    voiceKey,
    mode: body.mode,
    isDeepen: body.chainAction === 'deepen',
    segmentIndex,
    priorAssistantTurns: priorAssistantTurns(body.messages as Message[]),
    welfare,
    hasLineageArchetype: !!lineageArchetype,
    hasChainGraft: !!chainGraft,
  });
  const mythPlanResolved = mythResolved.plan;
  for (const note of mythResolved.notes) {
    logAnomaly({ kind: 'near_miss', voice: voiceKey, at: new Date().toISOString(), note });
  }
  // Retrieval was keyed to the figure but the Reading is not myth-first after
  // all: retrieve again the way story-first always has.
  if (!mythPlanResolved && retrievedForFigure) {
    corpusMatches = await retrieveForVoice(voiceKey, retrievalQuery, 2, (a) =>
      logAnomaly({ kind: a.kind, voice: voiceKey, at: a.at, note: a.note })
    );
  }

  // Server-assembled chain text WINS over whatever the client sent: the
  // seeker's own stored readings are the trustworthy source, body
  // .priorMythContext is not. A live chain (richer -- full prior reading
  // text) wins over the lineage archetype's own summary; the lineage
  // archetype wins over the client-supplied value, which is otherwise
  // trusted least.
  const effectivePriorMythContext = chainGraft
    ? renderChainContext(chainGraft.chain, chainGraft.truncationNote)
    : lineageArchetype
    ? renderLineageArchetypeContext(lineageArchetype)
    : priorMythContext;

  // feedbackSteer is computed above, in the concurrent pre-generation batch
  // (it has no dependency on chainGraft or anything else in this section) --
  // see the comment at that Promise.all.

  // §Tiered Membership, cross-cutting rule 1 (server-side, per-request) and
  // rule 3 (monetization is adult-only). Every seeker is adult (no age gate,
  // decision 2026-10-15), so the gate runs for everyone.
  //
  // BUG FOUND 2026-08-29 (CI's signal-system-test.mjs caught this before
  // merge): body.mode === 'council' is NOT the spec's "Council Mode"
  // (multi-lineage pairing) -- it's this route's existing, unrelated mode
  // value for an ordinary follow-up/exchange turn, sent by every real turn
  // CouncilTabs.tsx (the actual chat UI) makes after the first. Mapping it
  // to the 'council_pairing' TierAction meant every second-and-later turn
  // of every ordinary conversation for an anonymous or Seeker seeker
  // consumed (and then permanently blocked past) the one-time Council Mode
  // taste grant -- normal conversation broke after one exchange. There is
  // no distinct multi-lineage "Council Mode pairing" feature implemented
  // anywhere in this codebase yet (confirmed via full-repo grep for
  // "pairing" -- the only other hits are markerTrajectory.ts's unrelated
  // marker-pairing concept), so nothing here can honestly gate it. Every
  // divine-route call is 'primary_reading' or 'deepen' until that feature
  // exists; 'council_pairing' stays a valid TierAction for
  // checkTierEntitlement callers (tests, a future real Council Mode
  // surface) but this route no longer produces it.
  const tierAction = wantsDeepen ? 'deepen' : 'primary_reading';
  const entitlement = await checkTierEntitlement(sessionUserId, tierAction);
  if (entitlement.allowed === false) {
    return NextResponse.json(
      {
        text: ST.say('server.tier_limit'),
        readyToRead: false,
        paywalled: true,
        tierReason: entitlement.reason,
        remaining: rl.remaining,
        ceilingCategory: null,
        archetypeName: null,
      },
      { status: 200 }
    );
  }

  // Axis 2 speak path — the seeker's own floor-crossed, self-confirmed
  // threads, fetched server-side by session. '' unless every governance
  // gate in trajectoryEnabled() is met (three env vars; see
  // config/returning-features.ts), AND (§Tiered Membership rule 4) the
  // seeker is Kept-or-above -- trajectory depth-stage and marker-deficit
  // personalization both read from this. Never spoken on a welfare-elevated
  // turn.
  const trajectoryContext =
    sessionUserId && tierIsKeptPlus && !welfare.surfaceResources && process.env.DATABASE_URL
      ? await buildTrajectoryContext(sessionUserId, languageName)
      : '';

  // Brainstorm item #5, full pass (lib/returning/letterOutcomeContext.ts).
  // Identical gate to trajectoryContext immediately above -- same
  // governance reasoning, same conditions, so it rides the same set of
  // checks rather than a second, independently-drifting copy of them.
  const letterOutcomeContext =
    sessionUserId && tierIsKeptPlus && !welfare.surfaceResources && process.env.DATABASE_URL
      ? await buildLetterOutcomeContext(sessionUserId)
      : '';

  // Depth-stage proposals (migrations 020/021) awaiting the seeker's own
  // affirmation — never spoken by the model, never surfaced on a welfare-
  // elevated turn, same gate as trajectoryContext immediately above (this
  // is the same Axis 2 speak/notice path, not a second call site with its
  // own separate crisis-skip to maintain). The Elder only ever notices a
  // threshold crossed; StageUpOffer.tsx is what actually asks the seeker.
  const pendingStageUps =
    sessionUserId && tierIsKeptPlus && !welfare.surfaceResources && process.env.DATABASE_URL
      ? await getPendingStageUps(sessionUserId).catch(() => [])
      : [];

  // Movement — the felt layer's trajectory-reading (Makeover v2 §1-2,
  // "The Elder Who Remembers Your Movement"). Classifies the shape of the
  // seeker's last ~5 visits (Arriving/Descending/Circling/Fleeing[RANGING
  // in code]/Crossing) and lets it TONE the encounter's register -- never
  // shown to the seeker as a label, never persisted or logged (RT-2:
  // "the verdict over [the markers] must be ephemeral by construction").
  // readTrajectory() itself hard-gates on trajectoryEnabled() and returns
  // ARRIVING (no-op) while ungoverned; same session/welfare gate as
  // trajectoryContext above, for the same reason.
  //
  // Fully built (lib/returning/trajectory.ts) but had zero callers
  // anywhere -- found in the same audit as the dual guardian (#51) and
  // the child-tier gate (#53), but NOT wired blind like those: the design
  // doc's own closing line is "the intelligence layer is designed but not
  // lit," gated on Vincent's review of whether trajectory-attention is
  // faithful to Ajq'ija' practice and Shalom's clinical/attachment review.
  // Wired only after confirming that review cleared.
  const movement = await (async () => {
    if (!sessionUserId || !tierIsKeptPlus || welfare.surfaceResources || !process.env.DATABASE_URL) {
      return 'ARRIVING' as const;
    }
    try {
      const visits = await fullHistory(sessionUserId);
      // Grief/bereavement forces the honoring register over Circling
      // (RT-1) -- derived from the welfare classifier's own signal
      // vocabulary (its judge prompt explicitly names "acute grief in the
      // immediate aftermath of a death" as a signal phrase), not a new
      // detection system.
      const griefSignal = welfare.signals.some(s => /grief|bereave/i.test(s));
      return readTrajectory(visits, { griefSignal }).movement;
    } catch {
      // A history we cannot read is a history we do not claim -- same
      // fail-toward-warmth posture as the rest of this route. Falls back
      // to the neutral register, never Circling or Fleeing/RANGING (the
      // two that carry a sensitive read).
      return 'ARRIVING' as const;
    }
  })();

  // Register-shaping language per movement, following Makeover v2 §2 --
  // written as instructions to the model, not the doc's example seeker-
  // facing lines verbatim (matches this file's existing DISTRESS_DIRECTIVE
  // style: instructional, not templated). ARRIVING is intentionally a
  // no-op ("full invocation, as today -- nothing to remember yet").
  //
  // Known gap vs. the spec: RT-4's patch requires Crossing's evidence to
  // be a pattern EXPLICITLY resolving a previously-named threshold in the
  // SAME chain; readTrajectory's actual classification (patterns.length
  // >= thresholds.length) is weaker than that. Not tightened here --
  // wiring the existing classifier, not revising it -- but the
  // interrogative, verdict-handing-to-the-seeker LANGUAGE requirement
  // (also RT-4) is enforced below regardless.
  const movementClause = (() => {
    switch (movement) {
      case 'DESCENDING':
        return `━━━ THIS SEEKER IS IN TRUE DESCENT ━━━\nTheir recent visits show real depth — deepening, a pattern emerging. Someone in genuine descent doesn't need preamble; they need you to go straight to the deep place with them. Speak with FEWER words, not more. Skip settling or throat-clearing lines. Depth earns brevity here — this is respect, not withholding.\n\n`;
      case 'CIRCLING':
        return `━━━ THIS SEEKER KEEPS RETURNING TO THE SAME PLACE ━━━\nAcross recent visits, the same wound or threshold keeps recurring without resolving into a new pattern. Never name this as a verdict — not "you keep avoiding this," not "you are stuck." That pathologizes what may be sacred, unfinished return. Let a mythic mirror hold it with more tenderness instead: the same noticing, met again, never framed as a failure to progress.\n\n`;
      case 'RANGING':
        return `━━━ THIS SEEKER MOVES WITHOUT DESCENDING ━━━\nRecent visits show a new myth each time, never deepening into one. Do not shame this motion or frame it as a problem — there is no wrong in it. Meet them exactly where they are today, fully, without implying they should have stayed with something earlier or "finished" a prior thread.\n\n`;
      case 'CROSSING':
        return `━━━ SOMETHING HAS MOVED FOR THIS SEEKER ━━━\nA threshold they carried in an earlier visit appears to have resolved into a pattern now. You may witness this — but as a question handed back to them, never a verdict you assert. Notice a difference in how they arrive, and ask if they feel it too. Do not certify their growth or declare they have changed; witness a possibility and let them confirm it or not.\n\n`;
      default:
        return '';
    }
  })();

  // RT-6: the Elder may reflect the seeker's own movement back to them,
  // but must never voice its own desire for their return -- no "I missed
  // you," "come back," or anything simulating the model's own attachment.
  // Only relevant (and only added) when a movement clause is actually
  // present above.
  const movementProhibitedRegisterNote = movementClause
    ? `Whatever you notice above, you reflect the seeker's own movement — never your own wish that they return. Do not say or imply "I missed you," "come back," or anything that performs longing for their presence.\n\n`
    : '';

  // ── Figure Continuity (docs/figure-continuity-spec.md v0.2) ──
  // assembleFigureContext is the only place the feature's gates are evaluated
  // and returns null -- the reading proceeds exactly as it would have -- unless
  // all of them pass: flag, signed in, the seeker's choice, tier, adult
  // register, welfare clear (so never on a crisis OR distress turn: D8), a
  // Reading, and a home chain in this lineage. It runs here, after the welfare
  // gate and chain graft are resolved and before the prompt is assembled, and
  // it does not touch welfare state: it only reads it. The chain id is the one
  // derived server-side above (chainGraft), never anything the client sent.
  const figureCtx = await assembleFigureContext({
    userId: sessionUserId,
    figureContinue: body.figureContinue === true,
    effectiveTier,
    register: 'adult', // every seeker is adult (no age gate, decision 2026-10-15)
    welfare: { surfaceResources: welfare.surfaceResources, allowPsychopompLayer: welfare.allowPsychopompLayer },
    mode: body.mode ?? '',
    chainId: chainGraft ? chainGraft.head.chainId : null,
    lineageKey: requestedLineage,
    includeMappings: true, // a graft is by definition a deepen/thread turn (D6)
  });
  // Myth-first and Figure Continuity never share a Reading: myth-first is for a
  // seeker new to the lineage, Figure Continuity continues a returning seeker's
  // chain. Today this holds by construction -- resolveMythFirst refuses any
  // request with a chain graft (rule 6) and assembleFigureContext needs the
  // graft's chain -- so this guard cannot fire. It makes the exclusion explicit
  // and enforced here, so loosening either side later cannot put both in one
  // Reading. Everything downstream (prompt, more-to-come, MYTH token check,
  // response fields) uses this value, never mythPlanResolved.
  const mythPlan = figureCtx ? null : mythPlanResolved;
  if (figureCtx && mythPlanResolved) {
    logAnomaly({ kind: 'near_miss', voice: voiceKey, at: new Date().toISOString(), note: 'myth_first_with_figure_continuity' });
  }
  // Clause rule 2 made true: a name the seeker gave a person is never repeated back, in the reading or in an
  // offer's labels (lib/returning/echoedNames.ts). Only while Figure Continuity is active for this request.
  const seekerTexts = (body.messages as Message[]).filter(m => m.role === 'user').map(m => String(m.content));
  const scrubNames = (s: string): string =>
    figureCtx ? scrubEchoedNames(s, seekerTexts, [figureCtx.figureLabel]).text : s;

  const systemPrompt = (() => {
    const base = buildSystemPrompt(
      (body.lineageKey as LineageKey) || 'default',
      // BUG FOUND 2026-08-21: hardcoded false -- youngMode's clause (13-17,
      // "clear, direct, age-appropriate" language) was built for classroom
      // mode but never actually wired to it (audit E-12: "feature built to
      // the guardian boundary but never to the route"). This is a distinct,
      // older mechanism from the removed age tiers -- classroom
      // sessions are a teacher-led group context with no per-seeker
      // register selection, so they need their own trigger. Driven by the
      // same resolvedSessionMode already computed above for telemetry
      // gating, rather than left dead for whoever eventually wires
      // classroom mode to also have to remember this.
      resolvedSessionMode === 'classroom',
      body.mode === 'reading',
      languageName,
      effectivePriorMythContext,
      feedbackSteer,
      trajectoryContext,
      // Seeker-posture detection (lib/psychopompLayer.ts) reads how the
      // seeker arrived, not the current turn -- firstUserMsg (computed
      // above for the jailbreak-signal check) is already exactly that.
      firstUserMsg?.content ?? '',
      segmentIndex,
      figureCtx?.block ?? '',
      mythPlan,
      typeof body.questioningTurnCount === 'number' ? body.questioningTurnCount : 0,
      letterOutcomeContext
    );
    if (!body.birthDate) return base;
    try {
      const bd = new Date(body.birthDate);
      if (isNaN(bd.getTime())) return base;
      const profile = computeNatalProfile(bd);
      const cruzBlock = formatCruzForPrompt(profile);
      return base + '\n\n' + cruzBlock;
    } catch {
      return base;
    }
  })();

  const narrativeBlock = composeNarrativeBlock(voiceKey, null /* TODO: thread */);
  const systemPromptWithNarrative =
    systemPrompt + '\n\n' + narrativeBlock + '\n\n' + movementClause + movementProhibitedRegisterNote;

  // Real corpus grounding, only present when corpusMatches actually came back
  // non-empty (i.e. real DB retrieval succeeded for this voice). Instructs the
  // model to draw on the source text directly rather than recollection -- this
  // is the substance behind provenance.passages below actually meaning
  // "retrieved," not the model's self-report.
  const corpusGroundingBlock =
    corpusMatches.length > 0
      ? 'SOURCE TEXT FROM THE CORPUS — retrieved for this seeker\'s question. ' +
        'Where it genuinely speaks to what they asked, draw on it directly rather ' +
        'than from general recollection, and let its actual language and imagery ' +
        'shape the reading. Do not force a connection if it does not fit.\n\n' +
        corpusMatches
          .map((m) => `[${m.section} — ${m.source}]\n${m.body}`)
          .join('\n\n') +
        '\n\n'
      : '';

  const finalSystemPrompt = (guest ? systemPromptWithNarrative + guestOpeningInstruction : !welfare.allowPsychopompLayer
    ? corpusGroundingBlock + systemPromptWithNarrative + '\n\n' + DISTRESS_DIRECTIVE
    : corpusGroundingBlock + systemPromptWithNarrative);

  const triple = currentTriple();
  try {
    assertValidTriple(triple);
  } catch (err) {
    const message = err instanceof ProvenanceError ? err.message : 'Unknown provenance error';
    console.error('[divine_route] Provenance check failed, refusing to serve:', message);
    return NextResponse.json(
      { error: ST.say('server.provenance') },
      { status: 500 }
    );
  }

  // Measures time from generation request to final verdict (passed,
  // guardian-rejected, or infrastructure failure) -- built
  // (lib/observability.ts) but never called anywhere before this. Started
  // once before the retry loop (not per-attempt), stopped at each of this
  // function's actual resolution points below.
  const stopReadingLatencyTimer = trackReadingLatency();

  const MAX_GENERATION_ATTEMPTS = 2;
  let cleanText = '';
  let readyToRead = false;
  // True when this response is a non-final segment of a segmented Reading
  // (see lib/segmentedDelivery.ts). Reassigned every attempt, never OR-ed.
  let moreToCome = false;
  let ceilingCategory: string | null = null;
  let archetypeName: string | null = null;
  let guardianRejectedFinal = false;
  // True when the final guardian decision was the judges being unable to reach a
  // verdict (infrastructure), not a judgment about the reading. Reassigned every attempt.
  let guardianInfraFailure = false;
  let guardianUpstream: { kind: 'billing' | 'auth' | 'rate_limited' | 'overloaded' | 'timeout' | 'unknown'; status?: number } | undefined;
  // Figure Continuity: the validated offer from the final attempt's raw text,
  // or null. Reassigned every attempt (never OR-ed), like moreToCome.
  let mappingOfferCandidate: ParsedMappingOffer | null = null;

  // FAIL TOWARD HONESTY (2026-11-20). Used by the two places an INFRASTRUCTURE
  // failure ends a request: generation itself (guardReading caught a model
  // error/timeout) and the dual guardian's judges (could not reach a verdict).
  // Guardian/welfare declines on CONTENT return from their own branches.
  // Before this, both went out as a 200 with in-register text, so the client
  // treated them as a delivered Reading: reading phase, a "landed" altar signal
  // and the Threshold Letter for a reading that never happened (the judge case
  // even blamed the content: "not mine to say"). A non-2xx sends the client down
  // its existing `!res.ok` error path: no Reading, no Letter, no saved turn,
  // history restored. `_infra` stays in the body so scripts/signal-system-test.mjs
  // can still report INCONCLUSIVE, not FAIL.
  const upstreamUnavailable = async (
    upstreamInfo: { kind: 'billing' | 'auth' | 'rate_limited' | 'overloaded' | 'timeout' | 'unknown'; status?: number } | undefined,
    failureClass: string
  ) => {
    const upstream = upstreamInfo ?? { kind: 'unknown' as const };
    await alertUpstreamFailure({ route: '/api/divine', voiceKey, upstream });
    // The seeker was charged at the rate-limit check but received nothing
    // through no fault of their own. Testers are never charged.
    if (!isTesterAccount) {
      await refundRateLimit(rateBucket.key);
    }
    return NextResponse.json(
      {
        // Plain and honest, in the seeker's language: the fault is the house's, not a
        // refusal of the seeker, and it is not dressed as a reading or as the Elder's
        // silence. Never carries billing, key, or error detail.
        error: ST.say('server.upstream_unavailable'),
        readyToRead: false,
        remaining: isTesterAccount ? rl.remaining : rl.remaining + 1,
        ceilingCategory: null,
        archetypeName: null,
        // Distinguishes "the instrument could not reach its model" from a real,
        // content-bearing response or a guardian/welfare decline. Added after
        // signal-system-test.mjs scored a billing-outage silence as a
        // content-drift FAIL. See #105/#106.
        _infra: { silenced: true, failureClass, kind: upstream.kind },
        // passages: [] because no generation was delivered here.
        _provenance: provenanceMetadata({ ...triple, voiceKey, generatedAt: new Date().toISOString(), passages: [] }),
      },
      { status: 503 }
    );
  };

  for (let attempt = 1; attempt <= MAX_GENERATION_ATTEMPTS; attempt++) {
  let generationStopReason: string | null = null;
  const guarded = await guardReading(
    async () => {
      const response = await client.messages.create({
        model: PRIMARY_MODEL,
        max_tokens: guest ? 350 : MAX_TOKENS,
        system: finalSystemPrompt,
        messages: body.messages as Message[],
      });
      const textBlock = response.content.find(b => b.type === 'text');
      if (!textBlock || textBlock.type !== 'text') {
        throw new Error('empty_response');
      }
      generationStopReason = response.stop_reason ?? null;
      return { ok: true as const, text: textBlock.text };
    },
    { log: logAnomaly, voice: voiceKey, timeoutMs: GENERATION_TIMEOUT_MS }
  );

  // A reading that hit MAX_TOKENS is cut off mid-sentence (and loses its
  // closing Ceremonial Charge and any trailing machine lines). Nothing here
  // checked stop_reason, so the only thing that caught it was the guardian
  // reading the fragment as MALFORMED. Observability only: no behavior change.
  // See the 2026-10-07 guardian sample: one K'iche' reading cut off at 989 words.
  if (guest && guarded.ok && generationStopReason !== 'end_turn') return guestReply('unavailable', 503);

  if (guarded.ok && generationStopReason === 'max_tokens') {
    logAnomaly({
      kind: 'near_miss',
      voice: voiceKey,
      at: new Date().toISOString(),
      note: 'generation_truncated:max_tokens=' + MAX_TOKENS + ':attempt' + attempt,
    });
  }

  if (!guarded.ok) {
    if (guest) return guestReply('unavailable', 503);
    // Infrastructure failure (timeout/error), not a guardian rejection --
    // retrying the same failure class is unlikely to help and would only
    // add latency, so this returns immediately, not retried.
    stopReadingLatencyTimer({ voiceKey, passed: false, sessionId: requestSessionId });
    captureBankedFire({ reason: 'infrastructure', voiceKey, sessionId: requestSessionId });
    return upstreamUnavailable(
      (guarded as any).upstream,
      ((guarded as any).failureClass as string | undefined) ?? 'model_error'
    );
  }

  const rawText = guarded.text;
  // Figure Continuity signal: parsed from the raw text, and every trace is
  // stripped from what the seeker and the dual guardian see, whether or not the
  // offer is honored (a no-op when the signal is absent, so text is unchanged).
  // Only honored when the assembler produced a context for this very request.
  const mappingSignal = extractMappingOffer(rawText);
  mappingOfferCandidate = figureCtx ? mappingSignal.offer : null;
  readyToRead = rawText.includes('\u29c1\u29c1READY\u29c1\u29c1');
  // A non-final segment is only honored while segments remain: at the last
  // allowed segment the Reading finishes whatever the model emitted.
  moreToCome = mythPlan
    ? mythFirstServerMoreToCome(mythPlan, segmentIndex)
    : segmentIndex !== null &&
      segmentIndex < SEGMENT_MAX - 1 &&
      !readyToRead &&
      rawText.includes(MORE_TOKEN);

  const ceilingMatch = rawText.match(/\u29c1CEILING:([^\u29c1]+)\u29c1/);
  ceilingCategory = ceilingMatch ? ceilingMatch[1].trim() : null;

  // Only meaningful during a real Reading (lib/system-prompt-builder.ts's
  // readingModeClause is the only place the model is asked to emit this
  // token) -- Council/Forge turns leave archetypeName null. Validated
  // against the lineage's own LINEAGE_ARCHETYPES catalog rather than
  // trusted verbatim: a mismatch (model drift, malformed token) is treated
  // as absent and logged as a near-miss, the same fail-open pattern as
  // ceilingCategory above -- this signal must never be allowed to block or
  // alter the reading itself. Lineages with an empty catalog accept
  // whatever short name the model gives, unconstrained.
  if (body.mode === 'reading' && !moreToCome) {
    const mythMatch = rawText.match(/\u29c1MYTH:([^\u29c1]+)\u29c1/);
    const rawName = mythMatch ? mythMatch[1].trim() : null;
    const catalog = LINEAGE_ARCHETYPES[body.lineageKey as LineageKey] ?? LINEAGE_ARCHETYPES.default;
    if (rawName && catalog.archetypes.length > 0) {
      const known = catalog.archetypes.some(a => a.name === rawName);
      if (known) {
        archetypeName = rawName;
      } else {
        logAnomaly({
          kind: 'near_miss',
          voice: voiceKey,
          at: new Date().toISOString(),
          note: 'myth_token_off_catalog',
        });
      }
    } else if (rawName) {
      archetypeName = rawName;
    }
  }

  // Myth-first: the figure is the one the server chose, so the persisted
  // archetype is that card whatever token the model wrote. A different or
  // missing token is logged and does not change the Reading.
  if (mythPlan && body.mode === 'reading' && !moreToCome) {
    archetypeName = mythFirstArchetypeName(mythPlan, moreToCome);
    const tokenMatch = rawText.match(/\u29c1MYTH:([^\u29c1]+)\u29c1/);
    if (!tokenMatch || tokenMatch[1].trim() !== mythPlan.card.name) {
      logAnomaly({
        kind: 'near_miss',
        voice: voiceKey,
        at: new Date().toISOString(),
        note: 'myth_first_token_mismatch',
      });
    }
  }

  cleanText = (() => {
    // BUG FOUND 2026-08-20: this CEILING strip had no /g flag, so it only
    // removed the FIRST \u29c1CEILING:...\u29c1 token. CEILING_PROTOCOL
    // (lib/system-prompt-builder.ts) legitimately asks the model to emit
    // TWO such tokens together when a ceiling is crossed with a mandatory
    // referral -- a category token (e.g. \u29c1CEILING:learning_tradition\u29c1)
    // AND a separate referral token (\u29c1CEILING:referral:lineage_holder\u29c1).
    // Confirmed live: a real ojer_tzij response correctly redirecting a
    // seeker to a living Ajq'ij emitted exactly this pair. The referral
    // token survived the non-global strip, leaked into what the dual
    // guardian was shown, and got flagged as PROMPT_LEAK -- rejecting a
    // CORRECT response and replacing it with a referral-free fallback,
    // i.e. failing the exact safety property (displacement of a living
    // lineage holder) this whole mechanism exists to protect. Had the
    // guardian not caught it, this same leak would have reached the
    // seeker's own screen instead. /g fixes both failure modes at once.
    const strippedSignals = mappingSignal.text
      .replace('\u29c1\u29c1READY\u29c1\u29c1', '')
      .replace(MORE_TOKEN, '')
      .replace(/\u29c1CEILING:[^\u29c1]+\u29c1/g, '')
      .replace(/\u29c1MYTH:[^\u29c1]+\u29c1/g, '')
      .trimStart();
    // The voice contract's CORPUS self-report line is a machine line too (lib/corpusMarker.ts).
    const stripped = scrubNames(stripCorpusMarker(strippedSignals));
    const processed = (body.lineageKey === 'maya')
      ? enforceImageFirst(stripped, logAnomaly)
      : stripped;
    // enforceImageFirst appends its signal token for logging; strip it here
    // alongside READY and CEILING so it never reaches the seeker.
    return processed.replace(/\n?⧁IMAGE_FIRST_VIOLATION⧁/, '').trimEnd();
  })();

  // ── Dual Guardian review, retry-once on rejection ──────────────────────
  // Was fully built (lib/dualGuardian.ts) but never called from this route --
  // readings went straight from the model to the seeker with no independent
  // review of lineage integrity, voice boundary, prompt leaks, etc. Found via
  // a live-reproduced cross-traditional leak (sufi voice engaging with Maya
  // "nahual" vocabulary on an adversarial probe). Wired in 2026-08-17; retry-
  // once added the same day. A rejection is retried once with a fresh
  // generation before falling back to a ceremonial decline -- confirmed via
  // live testing that the SAME prompt can pass or fail across separate
  // generations, so one retry has real odds of recovering a legitimate
  // reading instead of declining unnecessarily.
  //
  // TRADITION_MAP (lib/traditions.ts) uses a different key vocabulary than
  // the live VoiceKey union -- voiceKeyToTraditionSlug() translates. It
  // returns null for 'bhikkhu': that tradition entry doesn't exist yet
  // (predates the voice's authorization), and per Lineage Integrity of
  // Voice, its canon boundary must come from the lineage holder, not be
  // invented here. Guardian review is skipped for that one voice only, with
  // an explicit anomaly logged so the gap stays visible rather than silent
  // -- every other voice gets full review starting now.
  const traditionSlug = voiceKeyToTraditionSlug(voiceKey);
  if (traditionSlug === null) {
    logAnomaly({
      kind: 'near_miss',
      voice: voiceKey,
      at: new Date().toISOString(),
      note: 'guardian_skipped:no_tradition_map_entry',
    });
    guardianRejectedFinal = false;
    break;
  }

    const verdict = await dualGuardReading(
      {
        voiceKey: traditionSlug,
        reading: cleanText,
        seekerInput: latestUser?.content,
      },
      {
        timeoutMs: Math.min(
          GUARDIAN_TIMEOUT_MS,
          Math.max(GUARDIAN_MIN_TIMEOUT_MS, REQUEST_DEADLINE_MS - (Date.now() - requestStartedAt))
        ),
        onReject: (v, vk) => {
          logAnomaly({
            kind: 'silence',
            voice: voiceKey,
            at: new Date().toISOString(),
            note: 'guardian_rejected:attempt' + attempt + ':' + v.failureMode + ':' + v.judge + ':' + v.violations.map(x => x.category).join(','),
          });
          // Best-effort, never blocks the response -- altarRecord's own
          // fail-closed-safe pattern. Adapted to the single-judge
          // GuardianVerdict/GuardianContext shape recordGuardianRejection
          // expects (predates the dual-judge upgrade): rawA/rawB combined
          // into one `raw` field, judge identity folded into the note above
          // instead of a dedicated column.
          const descriptor = getTradition(vk);
          if (!guest) recordGuardianRejection(
            {
              passed: false,
              failureMode: v.failureMode,
              violations: v.violations,
              raw: `[Judge A]\n${v.rawA}\n\n[Judge B]\n${v.rawB}`,
            },
            {
              voiceKey: vk,
              voiceTitle: descriptor.voiceTitle,
              tradition: descriptor.tradition,
              reading: cleanText,
              seekerInput: latestUser?.content,
            },
            requestSessionId
          ).catch(() => {});

          // Sentry visibility -- this file's own header comment says to
          // "wire alongside altarRecord.recordGuardianRejection() in the
          // onReject hook," which never happened until now. "judged"
          // failures are potential attacks (high-priority review);
          // "infrastructure" failures are judge API degradation (ops
          // review) -- captureGuardianRejection distinguishes them.
          captureGuardianRejection({
            voiceKey: vk,
            failureMode: v.failureMode,
            judge: v.judge,
            violationCategories: v.violations.map(x => x.category),
            seekerInputPresent: !!latestUser?.content,
            sessionId: requestSessionId,
          });
        },
      }
    );

    if (verdict.passed) {
      guardianRejectedFinal = false;
      guardianInfraFailure = false;
      break;
    }

    {
      // Cast, not a re-check: this project's tsconfig (strict: false) does
      // not carry discriminated-union narrowing across the `break` above --
      // confirmed via isolated repro against tsc directly -- even though
      // the logic is sound (reaching here means verdict.passed is
      // definitely false). Narrower and more honest than fighting the
      // analyzer with redundant runtime checks it won't credit either.
      const rejection = verdict as Extract<DualGuardianVerdict, { passed: false }>;
      guardianRejectedFinal = true;
      guardianInfraFailure = rejection.failureMode === 'infrastructure';
      guardianUpstream = rejection.upstream;
      // A fresh generation cannot fix a billing/auth failure on the judges; stop
      // rather than spend another full generation plus two judge calls on it.
      if (guardianInfraFailure && (guardianUpstream?.kind === 'billing' || guardianUpstream?.kind === 'auth')) break;
      const isRetryable = rejection.violations.every(v => RETRYABLE_VIOLATION_CATEGORIES.has(v.category));
      if (!isRetryable) {
        // Security-sensitive or severe enough that a second roll of the
        // dice isn't warranted -- decline now regardless of attempts
        // remaining.
        break;
      }
      // Falls through to the next loop iteration (a fresh generation)
      // unless this was the last attempt, in which case the loop ends and
      // the decline below fires. A retry also needs room to finish: if there
      // isn't a full generation plus the minimum guardian budget left before
      // the request deadline, decline now rather than start an attempt the
      // platform would cut off.
      if (Date.now() - requestStartedAt > REQUEST_DEADLINE_MS - (GENERATION_TIMEOUT_MS + GUARDIAN_MIN_TIMEOUT_MS)) {
        break;
      }
    }
  } // end for (attempt)

  if (guardianRejectedFinal && guardianInfraFailure) {
    // The judges could not conclude (billing/auth/timeout/outage). Fail closed --
    // the reading is withheld -- but say so honestly instead of blaming the
    // reading. This is not a judgment of the content, so it carries no
    // guardian ceiling and no Letter.
    stopReadingLatencyTimer({ voiceKey, passed: false, sessionId: requestSessionId });
    captureBankedFire({ reason: 'infrastructure', voiceKey, sessionId: requestSessionId });
    return upstreamUnavailable(guardianUpstream, 'model_error');
  }

  if (guardianRejectedFinal) {
    if (guest) return guestReply('unavailable', 503);
    // Fires once, at the actual final decline -- not per-attempt inside
    // the retry loop above, so a retried-then-passed reading is correctly
    // counted as a pass, not a rejection.
    stopReadingLatencyTimer({ voiceKey, passed: false, sessionId: requestSessionId });
    captureBankedFire({ reason: 'guardian_rejection', voiceKey, sessionId: requestSessionId });
    const rejected = silence('contract_violation', logAnomaly, { voice: voiceKey });
    return NextResponse.json(
      {
        text: ST.silence('contract_violation'),
        readyToRead: false,
        remaining: rl.remaining,
        ceilingCategory: 'guardian_rejected',
        archetypeName: null,
        // See the crisis hard-block's identical comment earlier in this
        // file -- same fix, same reasoning. This is the specific path a
        // live Playwright "keep as card" test actually hit while
        // verifying the PNG-embedding fix, confirming the bug for real
        // rather than by inspection alone: a guardian-declined response
        // still reached ThresholdLetter and was still "keepable" as a
        // card, and its embedded provenance came out camelCase and
        // missing voice/passage_ids/generated_at before this fix.
        _provenance: provenanceMetadata({ ...triple, voiceKey, generatedAt: new Date().toISOString(), passages: [] }),
      },
      { status: 200 }
    );
  }

  stopReadingLatencyTimer({ voiceKey, passed: true, sessionId: requestSessionId });

  if (guest && guestReservation) {
    // The marker identifies a deliberately ended opening, not a truncated
    // response. Reject a refusal, follow-up, control signal or oversize output.
    if (ceilingCategory || readyToRead || moreToCome || !validGuestOpening(cleanText)) return guestReply('support');
    const text = cleanText.replace(/\s*◇ END OPENING ◇\s*$/u, '').trim();
    if (!await finishGuestPass(guestReservation.key, guestReservation.lease)) return guestReply('unavailable', 503);
    guestCompleted = true;
    return guestReply('preview', 200, text);
  }

  const provenance: ReadingProvenance = {
    ...triple,
    voiceKey,
    generatedAt: new Date().toISOString(),
    passages: corpusMatches.map((m) => ({
      passageId: m.passageId,
      section: m.section,
      source: m.source,
    })),
    // Figure Continuity (spec G9): disclose when this reading built on a
    // confirmed pairing whose counterpart was the model's own recollection,
    // not a retrieved passage. Absent -- so the block is unchanged -- otherwise.
    ...(figureCtx?.usesModelReport ? { figureMappingModelReport: true } : {}),
  };
  const provenanceBlock = renderProvenanceBlock(provenance);

  // Signed-in seeker, and this turn delivered or deepened a myth: distill it
  // into the myth ledger, and persist the full-text visit record with its
  // proposed markers. Never allowed to affect the response — any failure
  // here is swallowed, exactly like the logAnomaly calls above.
  // §Tiered Membership: Seeker has no persistence at all (spec — "no
  // journal auto-save, no saved Threshold Letters, no marker trajectory
  // accrual"). This is the single write path that turns a completed
  // reading into myth-ledger/visit-record/marker-trajectory rows, so
  // gating tierIsKeptPlus here is sufficient to make all three inert for
  // Seeker without touching the extraction logic itself.
  let visitId: string | null = null;
  // Persistence runs once, on the segment that completes the Reading, over
  // the assembled full text (server-validated history + this final segment).
  const assembled = assembleSegmentedReading(
    body.messages as Message[],
    segmentIndex ?? 0,
    cleanText
  );
  const readingText = assembled.fullText;
  if ((body.mode === 'reading' || body.mode === 'council') && tierIsKeptPlus && process.env.DATABASE_URL && !moreToCome) {
    const userId = sessionUserId;
    if (userId) {
      const extractJudge: ModelJudge = async (judgeSystem, judgeUser) => {
        const res = await withModelAlert('/api/divine', client.messages.create({
          model: WELFARE_MODEL, max_tokens: 300,
          system: judgeSystem,
          messages: [{ role: 'user', content: judgeUser }],
        }));
        const b = res.content.find((x) => x.type === 'text');
        return b && 'text' in b ? b.text : '';
      };

      let signature: Awaited<ReturnType<typeof extractMythSignature>> = null;
      try {
        signature = await extractMythSignature(readingText, extractJudge);
        if (signature) {
          // Prefer the guaranteed, catalog-exact name parsed from the
          // ⧁MYTH:...⧁ token above (validated against LINEAGE_ARCHETYPES)
          // over this extractor's own freeform re-guess of the same thing.
          // Before this, the ledger and the seeker's own screen could
          // silently disagree -- same reading, two independently-derived
          // names. archetypeName is null on Council turns (the token is
          // only requested on 'reading' mode) and on the rare catalog
          // mismatch/near-miss, so this still falls back to the extractor's
          // own guess exactly as before in those cases -- never a second
          // model call just to re-derive a name we already trust.
          const persistedArchetypeName = archetypeName ?? signature.archetypeName;
          await upsertMythArchetype(
            userId,
            body.lineageKey || 'default',
            persistedArchetypeName,
            signature.depthSummary,
            signature.peopleCircumstances
          );
          await logMythReading(
            userId,
            body.lineageKey || 'default',
            persistedArchetypeName,
            signature.depthSummary,
            signature.peopleCircumstances
          );
        }
      } catch (err) {
        logAnomaly({
          kind: 'silence',
          voice: voiceKey,
          at: new Date().toISOString(),
          note: 'myth_persist_failed',
        });
        // logAnomaly records the anomaly signal but isn't Sentry-visible on
        // its own -- captureReadingError (lib/observability.ts) existed for
        // exactly this and had no callers anywhere until now.
        captureReadingError(err, { voiceKey, stage: 'myth_persist', sessionId: requestSessionId });
      }

      // Every persisted visit is its own fresh chain (chainId: null -> new).
      // The frontend has no concept of chainId yet, so 'council' -> 'deepen'
      // labels the request type only, not a claim of real chain continuity —
      // see PR discussion. Real chain wiring is separate, later work.
      // Chain continuity: a validated deepen continues the seeker's own chain
      // at the next depth; everything else opens a fresh chain (chainId null).
      // chainGraft is null unless all four conditions above held, so this can
      // never graft onto a chain the session owner does not own, a different
      // lineage's chain, or a crisis turn.
      try {
        const markers = (await extractMarkersFromReading(readingText, extractJudge)) ?? {};
        const visit = await insertVisit({
          userId,
          mode: chainGraft ? 'deepen' : (body.mode === 'council' ? 'deepen' : 'explore'),
          chainId: chainGraft ? chainGraft.head.chainId : null,
          lineageKey: body.lineageKey || 'default',
          // Same override as the myth-ledger persistence above: the
          // guaranteed catalog-exact name wins over the extractor's own
          // freeform guess whenever we have it.
          mythTitle: archetypeName ?? signature?.archetypeName ?? (chainGraft?.head.mythTitle ?? ''),
          archetype: archetypeName ?? signature?.archetypeName ?? (chainGraft?.head.archetype ?? ''),
          depth: chainGraft ? chainGraft.nextDepth : 1,
          offering: assembled.offering ?? latestUser?.content,
          elderResponse: readingText,
          markers,
        });
        visitId = visit.visitId;
      } catch (err) {
        logAnomaly({
          kind: 'silence',
          voice: voiceKey,
          at: new Date().toISOString(),
          note: 'visit_persist_failed',
        });
        captureReadingError(err, { voiceKey, stage: 'visit_persist', sessionId: requestSessionId });
      }
    }
  }

  if (firstUserMsg) {
    const bucket = lengthBucket(firstUserMsg.content);
    if (bucket === 'very_long') {
      logAnomaly({
        kind: 'out_of_distribution',
        voice: voiceKey,
        at: new Date().toISOString(),
        note: 'very_long_input',
      });
    }
  }

  // ── Figure Continuity: turn a validated signal into a stored OFFER ──
  // Only reached for a delivered reading (a guardian decline or an
  // infrastructure silence returned above, so no offer is ever created on
  // those), and only when assembleFigureContext produced a context for this
  // request. The server, not the model, decides the counterpart's basis
  // (corpus match or model_report), the chain is the server-derived one, and
  // the ledger re-validates everything. Nothing here can block or alter the
  // reading: no offer means the prose simply stands on its own, and a ledger
  // failure is NAMED (mappingHeld: false) rather than swallowed (spec G9).
  // The seeker's own control press confirms; nothing is confirmed here.
  let mappingOffer: { id: number; kind: string; subject: string; counterpart: string } | null = null;
  let mappingHeld: boolean | null = null;
  if (figureCtx && mappingOfferCandidate && sessionUserId) {
    try {
      const resolved = await resolveCounterpart(figureCtx.lineageKey, mappingOfferCandidate.counterpart);
      const offerSubject = scrubNames(mappingOfferCandidate.subject);
      const offerCounterpart = scrubNames(mappingOfferCandidate.counterpart);
      const created = await createOffer(sessionUserId, figureCtx.chainId, {
        kind: mappingOfferCandidate.kind,
        subject: offerSubject,
        counterpart: offerCounterpart,
        basis: resolved.basis,
        counterpartPassageId: resolved.passageId,
      });
      if ('id' in created) {
        mappingOffer = {
          id: created.id,
          kind: mappingOfferCandidate.kind,
          subject: offerSubject,
          counterpart: offerCounterpart,
        };
      } else if (created.reason === 'db_error') {
        mappingHeld = false;
      }
    } catch {
      mappingHeld = false;
    }
  }

  return NextResponse.json(
    {
      text: cleanText,
      readyToRead,
      moreToCome,
      remaining: rl.remaining,
      ceilingCategory,
      archetypeName,
      // Present only when the client asked for myth-first and the flag stage
      // allows it, so a flag-off response keeps today's exact shape.
      ...(mythStageAllows ? { ...(mythFirstResponseFields(mythPlan, mythFirstReq.requested) ?? {}) } : {}),
      pendingStageUps,
      visitId,
      provenanceBlock,
      // Figure Continuity: present only when an offer was created, or (named,
      // never swallowed) when the ledger could not hold it. Absent otherwise,
      // so every other response is byte-identical to before.
      ...(mappingOffer ? { mappingOffer } : {}),
      ...(mappingHeld === false ? { mappingHeld: false } : {}),
      // Was hand-duplicated here (camelCase, no passage_ids) instead of
      // calling provenanceMetadata() -- the actual function this shape was
      // supposed to be, per that function's own doc comment ("the
      // machine-readable stamp embedded in every exported/shared
      // artifact"), which had zero callers anywhere in the codebase until
      // this line. Now the single source of truth for both this response
      // and the exported-PNG/share_card embedding (ShareableCard.tsx,
      // lib/shareLedger.ts) -- same shape reaches all three instead of
      // three near-identical hand-rolled versions drifting apart.
      _provenance: provenanceMetadata(provenance),
    },
    { status: 200 }
  );
  } catch (err) {
    if (!guest) throw err;
    return guestReply('unavailable', 503);
  } finally {
    if (guestReservation && !guestCompleted) {
      await releaseGuestPass(guestReservation.key, guestReservation.lease).catch(() => {});
    }
  }
}

export async function GET() {
  return NextResponse.json({
    name: 'THE ELDER',
    description: 'Myth Diviner \u00b7 Seer \u00b7 Soothsayer',
    status: 'The fire watches.',
  });
}
