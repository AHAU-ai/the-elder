'use client'

import GuestReading from './GuestReading';
import type { GuestState } from '../../lib/guestPreview';
import { useState, useRef, useEffect, useCallback, lazy, Suspense } from 'react';
import LineageSelector from '../LineageSelector';
import { LineageKey, LINEAGES } from '../../lib/lineages';
import { buildSystemPrompt } from '../../lib/system-prompt-builder';
import OracleResponse from './OracleResponse';
// Split out of this file's own chunk -- CouncilTabs pulls in OracleResponse,
// ShareableCard, and ThresholdLetter too, and none of it is needed until
// well after lineage-select. Loading it eagerly meant every visitor
// downloaded and parsed ~250KB of Council-chat code before picking a
// lineage, behind a Suspense boundary with fallback={null} (blank screen)
// in app/page.tsx. importCouncilTabs() below is called proactively the
// moment lineage-select begins, so it's downloading in the background
// during the up-to-15s wisdom-quote overlay (LineageSelector.tsx) instead
// of blocking on first render of the council phase.
const importCouncilTabs = () => import('./CouncilTabs');
const CouncilTabs = lazy(importCouncilTabs);
import { initTouchEmbers, initQuestionPulse, initPlaceholderCycle, watchConsultReady, initScrollFire, applyFirstFlicker, setMultilingualLang, playLineageTone } from './enhancements';
import { setCeremonyDroneSuspended } from '../../lib/ceremonyDrone';
import FireAtmosphere from './FireAtmosphere';
import EmberDoor from './EmberDoor';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { elapsedSince, formatOrdinal } from '../../lib/i18n/format';
import { apiErrorMessage } from '../../lib/i18n/apiError';
import { useLocalizedLineages } from '../../lib/i18n/useLocalizedLineages';
import ReadingSignal from './ReadingSignal';
import ThresholdPause from './ThresholdPause';
import ShareableCard from './ShareableCard';
import { useLineSelection } from './useLineSelection';
import { suggestMarker, pullQuote, type MarkerType, type CardQuote } from '../../lib/mythopoetics/cardConfig';
import BreathingWait from './BreathingWait';
import { BREATH_CYCLE_MS } from '../../lib/breathTiming';
import { computeCruzMaya, todaysDaySign } from '../../lib/chol-qij';
import RecallLetter from './RecallLetter';
import TreeGlyph from './TreeGlyph';
import type { TreeStateMarker as TreeGlyphMarker } from '../../lib/mythopoetics/treeGeometry';
import { PhaseFade } from './PhaseFade';
import { WordReveal } from './WordReveal';
import ThresholdReception from './ThresholdReception';
import AppWayfinding from './AppWayfinding';
import { REFLECTION_COPY, fillCopy, type Reflection } from '../../lib/returning/reflection';
import { CARRY_COPY, CARRY_PRACTICES, fillCarry, type CarryView } from '../../lib/returning/carry';
import PortalDoorChoice from './PortalDoorChoice';
import FigureArrivalChoice from './FigureArrivalChoice';
import { readFigureArrival, offersFigureArrival, readPairingsCapability, type FigureArrivalOffer } from '../../lib/figureClient';
import { shouldSkipActivation } from '../../lib/lineageActivation';

// ─── PALETTE ──────────────────────────────────────────────────────────────────
const C = {
  obsidian: '#0a0806',
  gold:     '#d4a843',
  paleGold: '#e8c97a',
  ember:    '#c8601a',
  bone:     '#ede0c4',
  ash:      '#c4b89a',
  smoke:    '#a8916f',
  blood:    '#7a1a1a',
};

// Suspense fallback for the CouncilTabs chunk (see importCouncilTabs above).
// Deliberately minimal and quick -- normally on screen for at most a
// network round trip, since the chunk is usually already cached by now.
function CouncilTabsFallback() {
  return (
    <div style={{
      minHeight: 'var(--vh-full)',
      background: C.obsidian,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
    }}>
      <div style={{
        fontFamily: "'Gentium Plus', Georgia, 'Times New Roman', serif",
        fontStyle: 'italic',
        fontSize: '0.95rem',
        color: C.smoke,
        opacity: 0.6,
      }}>
        &hellip;
      </div>
    </div>
  );
}

// ─── THRESHOLD QUESTIONS ──────────────────────────────────────────────────────
const QUESTIONS = [
  {
    label: '"The same wound finds me, wherever I go."',
    text: 'I feel like I keep repeating the same pattern in my life — different people, different places, but the same wound finds me every time. What myth is living through me?',
  },
  {
    label: '"I was born for something I cannot yet name."',
    text: 'I have always felt I was born for something greater — a calling I cannot hear clearly, a purpose that eludes me. What myth am I living?',
  },
  {
    label: '"I am caught between two worlds, two selves."',
    text: 'I feel caught between two worlds — two identities, two loyalties, two ways of being. I do not know which one is truly me. What myth holds this tension?',
  },
  {
    label: '"I have descended. I am trying to find my way back."',
    text: 'I have experienced great loss — a death, a collapse, a shattering of the life I knew. I am in the dark and trying to understand what this descent means. What myth is this?',
  },
  {
    label: '"I feel nothing. I am numb to my own life."',
    text: 'I feel strangely disconnected from my own life — like I am watching it from a distance, unable to feel it fully. There is a numbness, a flatness. What myth lives in this emptiness?',
  },
];

const LOADING_LINES = [
  'The Elder reads the patterns in the fire…',
  'The myth is being named…',
  'The archetypes stir in the smoke…',
  'The Seer gazes into what lives through you…',
  'The fire speaks in shapes…',
  'What is hidden rises to the surface…',
  'There is no edge where you end and the fire begins…',
];

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

function formatMonthYear(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return 'an earlier visit';
  return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

function formatRelative(iso: string): string {
  const then = new Date(iso).getTime();
  if (isNaN(then)) return 'a while ago';
  const days = Math.floor((Date.now() - then) / 86400000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} month${months === 1 ? '' : 's'} ago`;
  const years = Math.floor(months / 12);
  return `${years} year${years === 1 ? '' : 's'} ago`;
}

type Question = typeof QUESTIONS[number];
type Phase = 'threshold' | 'myth-home' | 'myth-choice' | 'figure-arrival' | 'myth-transition' | 'lineage-select' | 'council' | 'idle' | 'loading' | 'reading' | 'thread' | 'error';

// Ceremonial intensity baseline per phase — the fire's felt presence at each stage.
// 'loading' (divining) surges, 'error' gutters rather than surging.
const PHASE_INTENSITY: Record<Phase, number> = {
  threshold: 0.26,
  'myth-home': 0.28,
  'myth-choice': 0.3,
  'figure-arrival': 0.3,
  'myth-transition': 0.3,
  'lineage-select': 0.35,
  council: 0.4,
  idle: 0.45,
  loading: 0.85,
  reading: 0.55,
  thread: 0.5,
  error: 0.22,
};

// Persistent fire memory (myth-as-home design, Part A §2): a small,
// additive baseline floor for a signed-in seeker with a current Core Myth
// Statement -- carries a qualitative warmth across sittings, distinct
// from the session-scoped phase/depth/presence layers above. Deliberately
// a single scalar, not per-marker addressable embers: FireAtmosphere has
// no architecture for discrete embers, and building one risks both
// reopening its own C8 governance decision (docs/fire-container-
// decision.md -- "the fire is ONE container") and reading as a de facto
// progress indicator once a seeker started noticing which embers glow
// steadier. No numeric readout anywhere, same discipline as depth-stage.
const MYTH_STATEMENT_FIRE_FLOOR = 0.15;
type Message = { role: 'user' | 'assistant'; content: string };
type ThreadEntry = { seeker: string; elder: string };
type MythEntry = {
  id: number;
  lineageKey: string;
  archetypeName: string;
  summary: string;
  peopleCircumstances: string;
  readingCount: number;
  updatedAt: string;
};
type ThresholdLetterEntry = {
  id: number;
  lineageKey: string;
  volatilizationPhrase: string;
  returnPhrase: string;
  returnGift: string;
  thresholdImage: string;
  createdAt: string;
};

// ─── SUB-COMPONENTS ───────────────────────────────────────────────────────────
function Divider({ symbol = '✦' }: { symbol?: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, margin: '18px 0', opacity: 0.38 }}>
      <div style={{ flex: 1, height: 1, background: `linear-gradient(90deg,transparent,${C.gold},transparent)` }} />
      <span style={{ color: C.gold, fontSize: '0.9rem' }}>{symbol}</span>
      <div style={{ flex: 1, height: 1, background: `linear-gradient(90deg,transparent,${C.gold},transparent)` }} />
    </div>
  );
}

function ElderEye() {
  return (
    <svg
      viewBox="0 0 70 70"
      fill="none"
      width="64"
      height="64"
      style={{
        display: 'block',
        margin: '0 auto 20px',
        filter: `drop-shadow(0 0 12px ${C.gold}) drop-shadow(0 0 28px rgba(212,168,67,0.22))`,
      }}
    >
      <circle cx="35" cy="35" r="32" stroke={C.gold} strokeWidth="0.5" strokeDasharray="4 6" opacity="0.35" />
      <circle cx="35" cy="35" r="22" stroke={C.gold} strokeWidth="0.3" strokeDasharray="2 8" opacity="0.18" />
      <path d="M4 35 Q35 7 66 35 Q35 63 4 35Z" stroke={C.gold} strokeWidth="1.2" fill="rgba(212,168,67,0.03)" />
      <circle cx="35" cy="35" r="10" stroke={C.ember} strokeWidth="1" fill="rgba(200,96,26,0.07)" />
      <circle cx="35" cy="35" r="5" fill={C.gold} opacity="0.92" />
      <circle cx="35" cy="35" r="2.2" fill="#050302" />
      {([[35, 20, 35, 15], [35, 50, 35, 55], [20, 35, 15, 35], [50, 35, 55, 35]] as const).map(
        ([x1, y1, x2, y2], i) => (
          <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={C.gold} strokeWidth="0.6" opacity="0.42" />
        )
      )}
    </svg>
  );
}

function OracleCorners() {
  return (
    <>
      <div style={{ position: 'absolute', top: 8, left: 8, width: 16, height: 16, borderTop: `1px solid ${C.gold}`, borderLeft: `1px solid ${C.gold}`, opacity: 0.5 }} />
      <div style={{ position: 'absolute', top: 8, right: 8, width: 16, height: 16, borderTop: `1px solid ${C.gold}`, borderRight: `1px solid ${C.gold}`, opacity: 0.5 }} />
      <div style={{ position: 'absolute', bottom: 8, left: 8, width: 16, height: 16, borderBottom: `1px solid ${C.gold}`, borderLeft: `1px solid ${C.gold}`, opacity: 0.5 }} />
      <div style={{ position: 'absolute', bottom: 8, right: 8, width: 16, height: 16, borderBottom: `1px solid ${C.gold}`, borderRight: `1px solid ${C.gold}`, opacity: 0.5 }} />
    </>
  );
}



function OracleText({ text }: { text: string }) {
  if (!text) return null;
  const paras = text.split(/\n\n+/).filter(Boolean);
  return (
    <>
      {paras.map((para, i) => (
        <p
          key={i}
          style={{
            marginBottom: i < paras.length - 1 ? 18 : 0,
            fontStyle: 'italic',
            lineHeight: 2.0,
            color: C.bone,
            fontSize: '1.12rem',
          }}
        >
          {para.split('\n').map((line, j, arr) => (
            <span key={j}>
              {line}
              {j < arr.length - 1 && <br />}
            </span>
          ))}
        </p>
      ))}
    </>
  );
}

// PhaseFade now lives in its own file (app/components/PhaseFade.tsx) --
// shared across the whole app, not just Threshold's own phase swaps.
// See that file's header for why it's entrance-only.

// ─── MAIN ─────────────────────────────────────────────────────────────────────
export default function Threshold({ showReception = false, guestState = null }: { showReception?: boolean; guestState?: GuestState | 'checking' | null }) {
  const { languageName, t, tp, locale } = useLanguage();
  const L = useLocalizedLineages();
  const formatRelative = (iso: string): string => {
    const e = elapsedSince(iso);
    if (e.kind === 'unknown') return t('time.unknown');
    if (e.kind === 'today') return t('time.today');
    if (e.kind === 'yesterday') return t('time.yesterday');
    return tp(`time.${e.unit}_ago` as 'time.days_ago', e.count);
  };
  const ordinal = (n: number) => formatOrdinal(locale, n);
  // No age gate. The door opens straight into the fire: a cold open shows the
  // reception beat (ThresholdReception) first, then advanceFromReception()
  // picks myth-home / myth-choice / lineage-select. A returning supplicant
  // whose breath gate was skipped this tab (showReception=false) starts at
  // lineage-select; the signed-in fetches below redirect from there.
  const [phase,        setPhase]        = useState<Phase>(showReception ? 'threshold' : 'lineage-select');
  const [ageExpiry, setAgeExpiry] = useState<number | null | 'checking'>('checking');
  useEffect(() => {
    let active = true;
    fetch('/api/age-check', { cache: 'no-store', signal: AbortSignal.timeout(6000) })
      .then(async response => response.ok ? (await response.json()).expiresAt : null)
      .then(value => { if (active) setAgeExpiry(Number.isSafeInteger(value) && value > Date.now() ? value : null); })
      .catch(() => { if (active) setAgeExpiry(null); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (typeof ageExpiry !== 'number') return;
    const timer = window.setTimeout(() => setAgeExpiry(null), Math.max(0, ageExpiry - Date.now()));
    return () => window.clearTimeout(timer);
  }, [ageExpiry]);
  const readingConfirmed = typeof ageExpiry === 'number' && ageExpiry > Date.now();
  const checkingReadingAccess = ageExpiry === 'checking';

  // ── observability refs (anonymous, no PII) ──
  const _sid = useRef(typeof crypto !== 'undefined' ? crypto.randomUUID() : Math.random().toString(36).slice(2))
  const _t0  = useRef(Date.now())
  const _exc = useRef(0)
  const _rdg = useRef(false)
  const _lin = useRef('unknown')
  const _ceiling = useRef<string|null>(null)
  const _prov    = useRef<{ corpusVersion?: string; modelVersion?: string; contractVersion?: string } | null>(null)

  const _log = (completed: boolean) => {
    if (_exc.current === 0) return
    fetch('/api/log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: _sid.current,
        lineage: _lin.current,
        exchangeCount: _exc.current,
        readingTriggered: _rdg.current,
        readingCompleted: completed,
        durationSeconds: Math.round((Date.now() - _t0.current) / 1000),
        crisisFlag: false,
        ceilingNamed: !!_ceiling.current,
        referralFired: (_ceiling.current ?? '').startsWith('referral:'),
        referralCategory: (_ceiling.current ?? '').startsWith('referral:')
          ? _ceiling.current!.split(':')[1]
          : null,
        hardCeilingHit: ['initiation','transmission','crisis','certainty'].includes(_ceiling.current ?? '')
          ? _ceiling.current
          : null,
      }),
    }).catch(() => {})
  }

  useEffect(() => {
    const _bye = () => _log(false)
    window.addEventListener('beforeunload', _bye)
    return () => window.removeEventListener('beforeunload', _bye)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Prefetch the CouncilTabs chunk the moment lineage-select begins, not
  // when phase first becomes 'council'. The wisdom-quote overlay
  // (LineageSelector.tsx's ActivationOverlay) holds for up to 15s after a
  // lineage is picked -- by design, that's a free download window. Fires
  // once; webpack dedupes/caches the import so this is a no-op if the
  // Suspense boundary above already resolved it first.
  useEffect(() => {
    if (phase === 'lineage-select') { importCouncilTabs(); }
  }, [phase])


  const [history,      setHistory]      = useState<Message[]>([]);
  const [firstReading, setFirstReading] = useState<string | null>(null);
  const [thread,       setThread]       = useState<ThreadEntry[]>([]);
  const [input,        setInput]        = useState('');
  const [showMirror,   setShowMirror]   = useState(false);
  const [inputReady,   setInputReady]   = useState(false);
  const [selectedQ,    setSelectedQ]    = useState<Question | null>(null);
  const [loadingText,  setLoadingText]  = useState(LOADING_LINES[0]);
  const [errorMsg,     setErrorMsg]     = useState('');
  const [lastAttempt,  setLastAttempt]  = useState('');
  const [shakeKey,     setShakeKey]     = useState(0);
  const [lineage,      setLineage]      = useState<LineageKey>('default');
  const [thresholdQ,   setThresholdQ]   = useState<string | null>(null);
  // C4: the inquiry a second telling carries into the next lineage's fresh
  // council session. Set when the seeker taps "hear it in another lineage",
  // consumed as the new session's prefilled (never auto-submitted) input,
  // then cleared so no later session inherits it.
  const [secondTellingInquiry, setSecondTellingInquiry] = useState<string | null>(null);
  const [remaining,    setRemaining]    = useState<number | null>(null);
  const [readyToRead,  setReadyToRead]  = useState<boolean>(false);
  // Beat-2 probing-instrument turn index (lib/beat2Instrument.ts). Inert for
  // every voice until that voice's instrument is reviewed and live server-
  // side -- sent on every request regardless, the same way mode/lineageKey
  // already are, so no route/prompt change is needed later to start reading
  // it. Reset alongside readyToRead/history on a fresh sitting.
  const [questioningTurnCount, setQuestioningTurnCount] = useState<number>(0);

  const [soundEnabled, setSoundEnabled] = useState(true);
  // S1: the council phase's runtime fire mute, lifted here so the "more"
  // control in CouncilTabs and the hoisted FireAtmosphere share one state.
  const [councilMuted, setCouncilMuted] = useState(false);
  const [firePulse, setFirePulse] = useState(0);
  // Progressive-immersion, council-boundary unification: CouncilTabs no
  // longer owns its own FireAtmosphere -- it reports its own pulse
  // contribution (base pulse + its per-tab bumps) up here via
  // onPulseChange, and the council phase's single hoisted fire (below)
  // reads this instead of firePulse while that phase is active.
  const [councilPulse, setCouncilPulse] = useState(0);

  const [authEmail,        setAuthEmail]        = useState<string | null>(null);
  const [savedMyths,       setSavedMyths]        = useState<MythEntry[]>([]);
  // Myth-as-home (Part A §1/§2). Server-computed, read once at session
  // start alongside the other signed-in fetches below -- never inferred
  // client-side. null for every seeker without a current statement
  // (including everyone until the Core Myth Statement branch this stacks
  // on top of actually lands), which is the same as "feature not present
  // yet" -- no separate stub path needed.
  const [currentMythStatement, setCurrentMythStatement] = useState<{ bodyText: string; version: number } | null>(null);
  const [priorMythContext, setPriorMythContext]  = useState<string>('');
  const [continuingMyth,   setContinuingMyth]    = useState<MythEntry | null>(null);
  // Figure Continuity (docs/figure-continuity-spec.md v0.2, section 3.1).
  // `figureArrival` is what the SERVER reported at arrival: the seeker's confirmed
  // figure and the lineage it is at home in, present only when the feature is lit
  // and every gate holds -- so while it is dark this stays null and nothing below
  // changes. `figureContinue` is the seeker's choice for THIS sitting only; it is
  // never persisted and resets whenever they return to the myths.
  const [figureArrival,    setFigureArrival]     = useState<FigureArrivalOffer | null>(null);
  const [pendingMyth,      setPendingMyth]       = useState<MythEntry | null>(null);
  const [figureContinue,   setFigureContinue]    = useState(false);
  // Whether the SERVER says to show the seeker's own pairings view and its link (spec 3.6). Absent
  // while the feature is dark, so nothing below renders and the signed-in row is unchanged.
  const [pairingsLink,     setPairingsLink]      = useState(false);
  const patternsPromiseRef = useRef<Promise<string> | null>(null);

  // Where the sitting goes once the reception beat is done. Myth-home takes
  // priority: a seeker who has written a Core Myth Statement arrives there
  // first, then continues to myth-choice/lineage-select from that unforced
  // screen (Part A §1).
  const advanceFromReception = useCallback(() => {
    setPhase(currentMythStatement ? 'myth-home' : savedMyths.length > 0 ? 'myth-choice' : 'lineage-select');
  }, [savedMyths, currentMythStatement]);

  const [archetypeArc, setArchetypeArc] = useState<Record<string, number>>({});
  // R1 (ADR-0014): the seeker's own first and most recent confirmed words for
  // one marker type. null whenever the server has nothing honest to show.
  const [reflection, setReflection] = useState<Reflection | null>(null);
  const [reflectionDismissed, setReflectionDismissed] = useState(false);
  // R2/R3 (ADR-0015): what the seeker chose to carry out of an earlier reading.
  const [carry, setCarry] = useState<CarryView | null>(null);
  const [carryDismissed, setCarryDismissed] = useState(false);
  const [carryReleaseFailed, setCarryReleaseFailed] = useState(false);
  const [recallLetter, setRecallLetter] = useState<ThresholdLetterEntry | null>(null);
  const [letterDismissed, setLetterDismissed] = useState(false);
  const [daySignToday, setDaySignToday] = useState<string | null>(null);
  // True once we know whether this seeker is anonymous or, if signed in, once
  // their saved myths and core myth statement have answered (either way).
  // Until then the crossing overlay is kept: skipping it on a seeker we cannot
  // yet tell is returning would drop their recall and race the data load.
  const [memberDataSettled, setMemberDataSettled] = useState(false);
  // Brainstorm item #1, full pass: the same data TreeState.tsx renders at
  // /tree, fetched here so myth-choice (the actual "welcome back" screen
  // for a returning signed-in seeker) can show a compact TreeGlyph
  // preview instead of leaving the tree undiscoverable behind a small
  // nav link. Empty array/zero are safe defaults -- TreeGlyph simply
  // isn't rendered when there's nothing to show (see the myth-choice
  // phase below).
  const [treeMarkers, setTreeMarkers] = useState<TreeGlyphMarker[]>([]);
  const [treeChainDepth, setTreeChainDepth] = useState(0);

  useEffect(() => {
    fetch('/api/auth/me')
      .then(r => r.json())
      .then(data => {
        if (!data?.email) { setMemberDataSettled(true); return; }
        setAuthEmail(data.email);
        setPairingsLink(readPairingsCapability(data));
        const mythsDone = fetch('/api/myth').then(r => r.json()).then(d => {
          const myths = d?.myths ?? [];
          setSavedMyths(myths);
          // Only auto-advance out of lineage-select — the reception beat
          // decides where to go itself (advanceFromReception), so a myths
          // fetch landing while still on that step must not skip it.
          if (myths.length > 0) setPhase(p => (p === 'lineage-select' ? 'myth-choice' : p));
        }).catch(() => {});
        // Defensive against the still-open feat/marker-depth-stage base
        // not yet on main by the time this stacks there for real -- the
        // route itself is present on this branch, but a 404/500 here
        // (schema not migrated on whatever DB this runs against) must
        // never break the rest of the returning-seeker flow above.
        const coreDone = fetch('/api/elder/core-myth-statement').then(r => r.json()).then(d => {
          if (d?.current?.bodyText) {
            setCurrentMythStatement({ bodyText: d.current.bodyText, version: d.current.version });
            // Same priority-race guarantee as the myths auto-advance above:
            // myth-home always wins over myth-choice if both apply, matching
            // advanceFromReception's own priority order.
            setPhase(p => (p === 'lineage-select' || p === 'myth-choice' ? 'myth-home' : p));
          }
        }).catch(() => {});
        Promise.all([mythsDone, coreDone]).then(() => setMemberDataSettled(true));
        // A grace note: a failed or empty lookup just means no reflection.
        fetch('/api/user/reflection').then(r => r.json()).then(d => {
          if (d?.reflection?.earlier?.value && d?.reflection?.latest?.value) setReflection(d.reflection);
        }).catch(() => {});
        fetch('/api/user/carry').then(r => r.json()).then(d => {
          if (d?.enabled === true && d?.carry?.id && (d.carry.practiceKey || d.carry.line)) setCarry(d.carry);
        }).catch(() => {});
        // Figure Continuity: ask the server whether to offer "continue as {figure}".
        // A failure, a stale deploy or an unlit feature all mean no offer.
        fetch('/api/user/history?head=1').then(r => r.json()).then(d => {
          setFigureArrival(readFigureArrival(d));
        }).catch(() => {});
        fetch('/api/myth/arc').then(r => r.json()).then(d => {
          const counts: Record<string, number> = {};
          (d?.arc ?? []).forEach((a: { archetypeName: string; count: number }) => {
            counts[a.archetypeName] = a.count;
          });
          setArchetypeArc(counts);
        }).catch(() => {});
        fetch('/api/threshold-letters').then(r => r.json()).then(d => {
          const letters: ThresholdLetterEntry[] = d?.letters ?? [];
          if (letters.length > 0) setRecallLetter(letters[0]);
        }).catch(() => {});
        fetch('/api/user/tree-state').then(r => r.json()).then(d => {
          if (d?.enabled && d?.treeState) {
            setTreeMarkers(d.treeState.markers ?? []);
            setTreeChainDepth(d.treeState.chainDepth ?? 0);
          }
        }).catch(() => {});
      })
      .catch(() => {});
  }, []);

  // C4: once the fresh council session has mounted with the carried
  // inquiry as its initial input, clear the handoff so no later session
  // inherits it. CouncilTab consumed it in its useState initializer on
  // mount; clearing here does not remount it.
  useEffect(() => {
    if (phase === 'council' && secondTellingInquiry) setSecondTellingInquiry(null);
  }, [phase, secondTellingInquiry]);

  // Chol Q'ij personal day-sign nudge — entirely client-side, only fires for
  // seekers who already gave a birth date for readings. Honest, not engineered.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const raw = localStorage.getItem('elder_birthdate');
    if (!raw) return;
    try {
      const birthDate = new Date(raw);
      if (isNaN(birthDate.getTime())) return;
      const natal = computeCruzMaya(birthDate).center.nahual.name;
      const today = todaysDaySign().nahual.name;
      if (natal === today) setDaySignToday(today);
    } catch { /* malformed stored birthdate — silently skip the nudge */ }
  }, []);

  useEffect(() => {
    try {
      if (sessionStorage.getItem('elder_letter_dismissed') === '1') setLetterDismissed(true);
    } catch { /* private mode — always show once */ }
  }, []);

  const dismissRecallLetter = useCallback(() => {
    setLetterDismissed(true);
    try { sessionStorage.setItem('elder_letter_dismissed', '1'); } catch { /* ignore */ }
  }, []);

  const signOut = useCallback(() => {
    fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setAuthEmail(null);
    setSavedMyths([]);
  }, []);

  // ── Shareable card ──
  const readingRef = useRef<HTMLDivElement>(null);
  const { selection, clearSelection } = useLineSelection(readingRef);
  const [cardOpen,   setCardOpen]   = useState(false);
  // Placeholder cast: never rendered as-is -- cardOpen only flips true
  // right after setCardLine receives a real pullQuote() result below.
  const [cardLine,   setCardLine]   = useState<CardQuote>('' as CardQuote);
  const [cardMarker, setCardMarker] = useState<MarkerType>('pattern');

  const threadEndRef = useRef<HTMLDivElement>(null);
  const intervalRef  = useRef<ReturnType<typeof setInterval> | null>(null);
  const inputRef      = useRef<HTMLInputElement>(null);
  const consultBtnRef = useRef<HTMLButtonElement>(null);
  const titleRef      = useRef<HTMLDivElement>(null);
  const rootRef       = useRef<HTMLDivElement>(null);

  useEffect(() => () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
  }, []);

  useEffect(() => {
    setMultilingualLang();
    applyFirstFlicker(titleRef.current);
    const c1 = initTouchEmbers();
    const c2 = initScrollFire(rootRef.current);
    const c3 = initQuestionPulse('.elder-q-card');
    const c4 = initPlaceholderCycle(inputRef.current);
    const c5 = watchConsultReady(inputRef.current, consultBtnRef.current);
    return () => { c1(); c2(); c3(); c4(); c5(); };
  }, []);

  const stopLoading = useCallback(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    intervalRef.current = null;
  }, []);

  const startLoadingCycle = useCallback(() => {
    setLoadingText(LOADING_LINES[0]);
    let idx = 0;
    intervalRef.current = setInterval(() => {
      idx = (idx + 1) % LOADING_LINES.length;
      setLoadingText(LOADING_LINES[idx]);
    }, BREATH_CYCLE_MS);
  }, []);

  const runConsult = useCallback(
    async (userText: string, currentHistory: Message[], isFirst: boolean, isReadingMode: boolean = false) => {
      const savedHistory = currentHistory;
      const nextHistory: Message[] = [...currentHistory, { role: 'user', content: userText }];

      setPhase('loading');
      setErrorMsg('');
      setFirePulse(p => p + 1);
      startLoadingCycle();

      try {
        _exc.current += 1
        const res = await fetch('/api/divine', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ messages: nextHistory, lineageKey: lineage, mode: isReadingMode ? 'reading' : 'questioning', birthDate: typeof window !== 'undefined' ? localStorage.getItem('elder_birthdate') || undefined : undefined, languageName, questioningTurnCount }),
        });

        const raw = await res.text();
        let data: any;
        try {
          data = JSON.parse(raw);
        } catch {
          throw new Error(t('threshold.error_non_json', { status: res.status, body: raw.slice(0, 200) }));
        }

        if (!res.ok) {
          throw new Error(apiErrorMessage(data, t, tp, `HTTP ${res.status}`));
        }

        const elderText: string = data.text;
        if (!elderText) throw new Error(t('threshold.error_no_text'));

        if (typeof data.remaining === 'number') {
          setRemaining(data.remaining);
        }
        if (data.readyToRead) {
          setReadyToRead(true);
        }
        if (data.ceilingCategory) {
          _ceiling.current = data.ceilingCategory;
        }
        if (data._provenance) { _prov.current = data._provenance; }

        const fullHistory: Message[] = [
          ...nextHistory,
          { role: 'assistant', content: elderText },
        ];
        setHistory(fullHistory);

        // A questioning-mode response that comes back still carrying the
        // READY signal is the model asking its one allowed clarifying
        // question, not delivering the Reading — per the clarify-before-
        // decline instruction in system-prompt-builder.ts. Keep firstReading
        // unset so the seeker's reply is still treated as "first" and gets
        // sent back with mode: 'reading' (forcing a real answer, not a
        // second question). Route it through the existing thread display
        // rather than the full reveal, since it isn't the Reading yet.
        const isClarifyingQuestion = !isReadingMode && data.readyToRead;

        // Advance the Beat-2 turn index whenever another questioning-mode
        // turn is still coming (single-question voices unaffected: they
        // never read this count server-side, so incrementing it for them
        // is inert). Reset once a real Reading is about to be delivered so
        // a later returning-visitor sitting starts its instrument fresh.
        if (isClarifyingQuestion) {
          setQuestioningTurnCount(c => c + 1);
        } else if (isFirst) {
          setQuestioningTurnCount(0);
        }

        if (isFirst && !isClarifyingQuestion) {
          setFirstReading(elderText);
          _rdg.current = true;
          if (data._provenance?.voice) {
            fetch('/api/altar', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                sessionId: _sid.current,
                timestamp: new Date().toISOString(),
                nahual: 'unknown',
                trecena: 1,
                lineage: data._provenance.voice,
                signal: 'landed',
                // _provenance now comes from provenanceMetadata() (snake_case
                // keys, its own established shape) instead of a hand-rolled
                // camelCase duplicate -- /api/altar's own request contract is
                // unchanged (still camelCase), so only the read side here
                // needed updating, not the write side.
                corpusVersion:   data._provenance.corpus_version,
                modelVersion:    data._provenance.model_version,
                contractVersion: data._provenance.contract_version,
                mode: 'adult_individual',
              }),
            }).catch(() => {});
          }
          setPhase('reading');
        } else {
          setThread(t => [...t, { seeker: userText, elder: elderText }]);
          _rdg.current = true; _log(true)
          setPhase('thread');
          setTimeout(
            () => threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
            120
          );
        }

        setInput('');
        setSelectedQ(null);
        setLastAttempt('');
      } catch (err: any) {
        setHistory(savedHistory);
        setErrorMsg(err?.message || t('threshold.error_default'));
        setPhase('error');
      } finally {
        stopLoading();
      }
    },
    [startLoadingCycle, stopLoading, languageName, lineage, t, tp, questioningTurnCount]
  );

  const consult = useCallback(() => {
    if (phase === 'loading') return;
    const userText = input.trim() || selectedQ?.text || '';
    if (!userText) {
      setShakeKey(k => k + 1);
      inputRef.current?.focus();
      return;
    }
    setLastAttempt(userText);
    runConsult(userText, history, !firstReading, readyToRead && !firstReading);
  }, [phase, input, selectedQ, firstReading, history, runConsult]);

  const retry = useCallback(() => {
    if (lastAttempt) runConsult(lastAttempt, history, !firstReading);
  }, [lastAttempt, firstReading, history, runConsult]);

  const reset = useCallback(() => {
    stopLoading();
    setPhase('idle');
    setHistory([]);
    setFirstReading(null);
    setThread([]);
    setInput('');
    setSelectedQ(null);
    setErrorMsg('');
    setLastAttempt('');
    setReadyToRead(false);
    setQuestioningTurnCount(0);
    _ceiling.current = null;
  }, [stopLoading]);

  // The ceremonial drone sounds through the whole ceremony and falls silent
  // for the fireside chat -- the council, where the seeker talks with the
  // Elder. It fades (never snaps) and returns if the seeker leaves the council.
  useEffect(() => {
    setCeremonyDroneSuspended(phase === 'council');
    // Leaving Threshold altogether (unmount) must not leave the drone silenced.
    return () => setCeremonyDroneSuspended(false);
  }, [phase]);

  // Phase sets the ceremonial baseline; within reading/thread, depth of the
  // conversation nudges it further — a returning arc still deepens the fire,
  // it just no longer overrides the phase's own arc the way the old formula did.
  // (reading/thread are provably unreachable now -- see the dead-code note
  // at the bottom of this component -- so this branch is inert, but the
  // formula is shared with fireIntensity's use across every reachable
  // phase block below and isn't worth touching to prove that further.)
  const DEPTH_STEP = 0.02;
  const MAX_DEPTH_STEPS = 5;
  const phaseIntensity =
    phase === 'reading' || phase === 'thread'
      ? Math.min(1, PHASE_INTENSITY[phase] + Math.min(thread.length, MAX_DEPTH_STEPS) * DEPTH_STEP)
      : PHASE_INTENSITY[phase];
  // Persistent fire memory floor -- additive, never replacing the
  // session-scoped phase/depth layer above. See MYTH_STATEMENT_FIRE_FLOOR's
  // own comment for why this is one scalar, not per-marker embers.
  const fireIntensity = currentMythStatement
    ? Math.max(phaseIntensity, MYTH_STATEMENT_FIRE_FLOOR)
    : phaseIntensity;

  // Carry a stored myth into the council: the one path every myth card takes,
  // whether or not the figure arrival choice came first. Unchanged behavior,
  // lifted out of the card's onClick so the arrival choice can reuse it.
  const enterMyth = (m: MythEntry) => {
    setLineage((m.lineageKey as LineageKey) in LINEAGES ? (m.lineageKey as LineageKey) : 'default');
    setPriorMythContext(
      `Archetype: ${m.archetypeName}\n\n${m.summary}` +
      (m.peopleCircumstances ? `\n\nPeople and circumstances already named: ${m.peopleCircumstances}` : '')
    );
    patternsPromiseRef.current = fetch('/api/myth/patterns')
      .then(r => r.json())
      .then(d => d?.patterns ?? '')
      .catch(() => '');
    setContinuingMyth(m);
    setPhase('myth-transition');
  };

  // A myth card was chosen. Only on the myth the server says the figure is at
  // home in does the three-way arrival choice come first (spec 3.1); every other
  // card, and every card while the feature is dark, goes straight in exactly as
  // it always has.
  const chooseMyth = (m: MythEntry) => {
    if (offersFigureArrival(figureArrival, m.lineageKey)) {
      setPendingMyth(m);
      setPhase('figure-arrival');
      return;
    }
    setFigureContinue(false);
    enterMyth(m);
  };

  if (phase === 'council' && guestState === 'checking') return <CouncilTabsFallback />;
  if (phase === 'council' && guestState === 'available') {
    return <GuestReading initial="available" lineage={lineage} languageName={languageName}
      readingConfirmed={readingConfirmed} checkingReadingAccess={checkingReadingAccess} onReadingConfirmed={setAgeExpiry}
      onReturn={() => setPhase('lineage-select')} />;
  }

  if (phase === 'threshold') {
    return (
      <>
        {/* Same hoisted-sibling FireAtmosphere pattern as every beat below --
            one instance, held across threshold -> lineage-select -> ... so the
            fire never resets between beats. */}
        <FireAtmosphere soundEnabled={soundEnabled} intensity={fireIntensity} pulse={firePulse} />
        <PhaseFade key="threshold">
          <ThresholdReception onDone={advanceFromReception} />
        </PhaseFade>
      </>
    );
  }

  if (phase === 'council') {
    return (
      <>
        {/* Hoisted outside PhaseFade -- same sibling-persistence pattern as
            every other phase below (see the note on the myth-transition
            branch). This completes the progressive-immersion pass: the
            fire lit at the threshold now persists all the way through the
            actual reading, not just up to lineage-select. CouncilTabs no
            longer renders its own FireAtmosphere; it reports its own pulse
            contribution (tab-switch bumps) up via onPulseChange instead,
            which feeds this single instance's pulse during this phase. */}
        <FireAtmosphere soundEnabled={soundEnabled} intensity={fireIntensity} pulse={councilPulse} muted={councilMuted} onMutedChange={setCouncilMuted} hideMuteButton />
        {/* The wordless door to the Fire Meditation, beside the fireside chat. */}
        <EmberDoor />
        <PhaseFade key="council">
        {/* Fallback should be rare in practice -- importCouncilTabs() is fired
            as soon as lineage-select begins (see below), so this chunk is
            usually already cached by the time this renders. It only shows on
            a slow connection or an unusually fast click-through. */}
        <Suspense fallback={<CouncilTabsFallback />}>
          <CouncilTabs
            lineage={lineage}
            readingConfirmed={readingConfirmed} checkingReadingAccess={checkingReadingAccess} onReadingConfirmed={setAgeExpiry}
            soundEnabled={soundEnabled}
            pulse={firePulse}
            onPulseChange={setCouncilPulse}
            onReturn={() => { setPriorMythContext(''); setContinuingMyth(null); setFigureContinue(false); setPendingMyth(null); setCouncilPulse(0); setPhase('lineage-select'); }}
            priorMythContext={priorMythContext || undefined}
            signedIn={!!authEmail}
            birthDate={typeof window !== 'undefined' ? localStorage.getItem('elder_birthdate') || undefined : undefined}
            hasMythStatement={!!currentMythStatement}
            figureContinue={figureContinue}
            isNewSeeker={!currentMythStatement && !savedMyths.some(m => m.lineageKey === lineage)}
          />
        </Suspense>
        </PhaseFade>
      </>
    );
  }

  if (phase === 'myth-transition' && continuingMyth) {
    return (
      <>
        {/* Hoisted OUTSIDE PhaseFade's keyed subtree (progressive-immersion
            pass) so it's the same element at the same tree position across
            every non-council phase -- React preserves this instance across
            phase changes instead of tearing it down and remounting, and
            FireAtmosphere's own internal `transition: filter/transform 1.4s
            ease` (unchanged) then genuinely ramps intensity instead of
            hard-jumping. Deliberately still INSIDE each phase's `if` branch,
            not lifted above the whole function -- see the design note on
            why full crossfade/persistence across the council boundary was
            assessed as too risky to also attempt this pass. */}
        <FireAtmosphere soundEnabled={soundEnabled} intensity={fireIntensity} pulse={firePulse} />
        <PhaseFade key="myth-transition">
        <ThresholdPause
          nahual={undefined}
          glyphColor={LINEAGES[continuingMyth.lineageKey as LineageKey]?.palette.primary ?? '#d4a843'}
          durationMs={6000}
          responsePromise={patternsPromiseRef.current ?? undefined}
          onComplete={(patterns) => {
            if (patterns) {
              setPriorMythContext(prev => `${prev}\n\nRecurring across your other stored myths: ${patterns}`);
            }
            setPhase('council');
          }}
        />
        </PhaseFade>
      </>
    );
  }

  if (phase === 'myth-home') {
    // Chrome-off threshold screen, mirroring the existing Threshold Letter
    // closing-screen treatment (Part A §1) -- but as an opening beat, not
    // a closing one. No CTA pressure: the path onward is present but
    // unforced, same standing (non-expiring) posture as the Core Myth
    // Statement invitation itself.
    return (
      <>
        <FireAtmosphere soundEnabled={soundEnabled} intensity={fireIntensity} pulse={firePulse} />
        {/* The wordless door to the Fire Meditation, from the front room too. */}
        <EmberDoor />
        <PhaseFade key="myth-home">
        <div style={{
          minHeight: 'var(--vh-full)',
          background: 'transparent', // CeremonyGround (root layout) paints the floor -- keep every opening beat see-through so the fire and embers stay continuous
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          fontFamily: "'Gentium Plus', Georgia, 'Times New Roman', serif",
          padding: '40px 20px',
        }}>
          <div style={{ maxWidth: 560, position: 'relative', zIndex: 1, textAlign: 'center' }}>
            <div style={{ fontSize: '0.56rem', letterSpacing: '0.28em', color: '#d4a843', textTransform: 'uppercase', opacity: 0.7, marginBottom: 28 }}>
              {t('threshold.core_myth_label')}
            </div>
            {currentMythStatement && (
              <div style={{ fontStyle: 'italic', color: '#fdf6e8', fontSize: '1rem', lineHeight: 1.9, marginBottom: 44 }}>
                <WordReveal text={currentMythStatement.bodyText} breathSynced carved />
              </div>
            )}
            <button
              onClick={() => setPhase(savedMyths.length > 0 ? 'myth-choice' : 'lineage-select')}
              className="ink-plate"
              style={{
                border: 'none',
                fontFamily: "'Gentium Plus', Georgia, serif",
                fontSize: '0.62rem',
                letterSpacing: '0.18em',
                padding: '8px 14px',
                cursor: 'pointer',
                textTransform: 'uppercase',
                textDecoration: 'underline',
              }}
            >
              {t('threshold.enter_fire')}
            </button>
          </div>
        </div>
        </PhaseFade>
      </>
    );
  }

  if (phase === 'figure-arrival' && pendingMyth && figureArrival) {
    // Figure Continuity arrival choice (spec 3.1). Same see-through shell as
    // myth-choice so the fire and embers stay continuous; the choice is made
    // each visit and never persisted. "Choose a different figure" goes back to
    // the myths, leaving everything untouched.
    const accent = LINEAGES[pendingMyth.lineageKey as LineageKey]?.palette.primary ?? '#d4a843';
    return (
      <>
        <FireAtmosphere soundEnabled={soundEnabled} intensity={fireIntensity} pulse={firePulse} />
        <PhaseFade key="figure-arrival">
          <div style={{
            minHeight: 'var(--vh-full)',
            background: 'transparent',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: "'Gentium Plus', Georgia, 'Times New Roman', serif",
            padding: '40px 20px',
          }}>
            <FigureArrivalChoice
              figureLabel={figureArrival.figureLabel}
              accent={accent}
              onContinue={() => { setFigureContinue(true); enterMyth(pendingMyth); }}
              onStepOut={() => { setFigureContinue(false); enterMyth(pendingMyth); }}
              onChoose={() => { setFigureContinue(false); setPendingMyth(null); setPhase('myth-choice'); }}
            />
          </div>
        </PhaseFade>
      </>
    );
  }

  if (phase === 'myth-choice') {
    return (
      <>
        <FireAtmosphere soundEnabled={soundEnabled} intensity={fireIntensity} pulse={firePulse} />
        <PhaseFade key="myth-choice">
      <div style={{
        minHeight: 'var(--vh-full)',
        background: 'transparent', // CeremonyGround (root layout) paints the floor -- keep every opening beat see-through so the fire and embers stay continuous
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: "'Gentium Plus', Georgia, 'Times New Roman', serif",
        padding: '40px 20px',
      }}>
        <div style={{ textAlign: 'center', marginBottom: 34, position: 'relative', zIndex: 1 }}>
          {/* Brainstorm item #1, full pass -- the tree is now part of the
              actual "welcome back" screen, not just a nav link a seeker
              would have to already know to look for. Only appears once
              at least one marker has taken root; a returning seeker with
              saved myths but no floor-crossed markers yet sees the
              unchanged header below, same as before this pass. */}
          {treeMarkers.length > 0 && (
            <div style={{ marginBottom: 12 }}>
              <TreeGlyph markers={treeMarkers} chainDepth={treeChainDepth} size={180} />
              <a
                href="/tree"
                style={{
                  display: 'inline-block', marginTop: 4, fontSize: '0.6rem', letterSpacing: '0.18em',
                  color: '#a8916f', textTransform: 'uppercase', textDecoration: 'underline', opacity: 0.75,
                }}
              >
                see your tree in full
              </a>
            </div>
          )}
          <div className="fire-shadow" style={{
            fontFamily: "'Cormorant Garamond', Georgia, serif",
            fontSize: 'clamp(1.6rem, 4vw, 2.4rem)',
            color: '#d4a843',
            letterSpacing: '0.2em',
            marginBottom: 10,
          }}>
            {t('threshold.still_burning')}
          </div>
          <div style={{ fontStyle: 'italic', color: '#c4b89a', fontSize: '0.92rem', opacity: 0.8 }}>
            {t('threshold.continue_or_begin')}
          </div>
          {savedMyths[0]?.updatedAt && (
            <div style={{ fontSize: '0.68rem', color: '#5a4a3a', letterSpacing: '0.08em', marginTop: 10 }}>
              {t('threshold.resting_since', { when: formatRelative(savedMyths[0].updatedAt) })}
            </div>
          )}
          {daySignToday && (
            <div style={{ fontSize: '0.72rem', color: '#d4a843', letterSpacing: '0.06em', marginTop: 8, fontStyle: 'italic' }}>
              {t('threshold.day_sign_today', { sign: daySignToday })}
            </div>
          )}
        </div>

        {carry && !carryDismissed && (() => {
          const practice = CARRY_PRACTICES.find(p => p.key === carry.practiceKey)?.text ?? null;
          const when = formatMonthYear(carry.at);
          const linkBtn: React.CSSProperties = {
            background: 'transparent', border: 'none', color: '#c4b89a', fontFamily: "'Gentium Plus', Georgia, serif",
            fontSize: '0.72rem', letterSpacing: '0.16em', textTransform: 'uppercase', textDecoration: 'underline',
            minHeight: 44, padding: '10px 16px', cursor: 'pointer',
          };
          return (
            <section
              aria-label={CARRY_COPY.returnHeading}
              style={{ width: '100%', maxWidth: 560, position: 'relative', zIndex: 1, marginBottom: 28, textAlign: 'center' }}
            >
              <div className="ink-plate" style={{ display: 'inline-block', maxWidth: '100%', textAlign: 'center', lineHeight: 1.7 }}>
                <div style={{ fontSize: '0.68rem', letterSpacing: '0.24em', textTransform: 'uppercase', marginBottom: 10 }}>
                  {CARRY_COPY.returnHeading}
                </div>
                {practice && (
                  <div style={{ fontSize: '0.88rem', marginBottom: carry.line ? 10 : 12 }}>
                    {fillCarry(CARRY_COPY.returnPractice, { when, practice })}
                  </div>
                )}
                {carry.line && (
                  <>
                    <div style={{ fontSize: '0.82rem', opacity: 0.9 }}>
                      {fillCarry(practice ? CARRY_COPY.returnLineAlso : CARRY_COPY.returnLineOnly, { when })}
                    </div>
                    <div style={{ fontStyle: 'italic', fontSize: '1rem', margin: '2px 0 12px', overflowWrap: 'anywhere' }}>
                      &ldquo;{carry.line}&rdquo;
                    </div>
                  </>
                )}
                <div style={{ fontSize: '0.72rem', opacity: 0.85 }}>{CARRY_COPY.returnFootnote}</div>
              </div>
              {carryReleaseFailed && (
                <div role="alert" style={{ fontSize: '0.78rem', color: '#c4b89a', marginTop: 8 }}>{CARRY_COPY.releaseFailed}</div>
              )}
              <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap' }}>
                <button type="button" style={linkBtn} onClick={() => setCarryDismissed(true)}>{CARRY_COPY.setDown}</button>
                <button
                  type="button"
                  style={linkBtn}
                  onClick={async () => {
                    setCarryReleaseFailed(false);
                    try {
                      const res = await fetch('/api/user/carry', {
                        method: 'DELETE',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ carryId: carry.id }),
                      });
                      // Fail loud: only a confirmed release removes it from view.
                      if (res.ok || res.status === 404) setCarry(null);
                      else setCarryReleaseFailed(true);
                    } catch { setCarryReleaseFailed(true); }
                  }}
                >
                  {CARRY_COPY.release}
                </button>
              </div>
            </section>
          );
        })()}

        {reflection && !reflectionDismissed && (
          <section
            aria-label={REFLECTION_COPY.heading}
            style={{ width: '100%', maxWidth: 560, position: 'relative', zIndex: 1, marginBottom: 28, textAlign: 'center' }}
          >
            <div className="ink-plate" style={{ display: 'inline-block', maxWidth: '100%', textAlign: 'center', lineHeight: 1.7 }}>
              <div style={{ fontSize: '0.68rem', letterSpacing: '0.24em', textTransform: 'uppercase', marginBottom: 10 }}>
                {REFLECTION_COPY.heading}
              </div>
              <div style={{ fontSize: '0.82rem', opacity: 0.9 }}>
                {fillCopy(REFLECTION_COPY.lineEarlier, { type: reflection.markerType, when: formatMonthYear(reflection.earlier.at) })}
              </div>
              <div style={{ fontStyle: 'italic', fontSize: '1rem', margin: '2px 0 10px', overflowWrap: 'anywhere' }}>
                &ldquo;{reflection.earlier.value}&rdquo;
              </div>
              <div style={{ fontSize: '0.82rem', opacity: 0.9 }}>
                {fillCopy(REFLECTION_COPY.lineLatest, { when: formatMonthYear(reflection.latest.at) })}
              </div>
              <div style={{ fontStyle: 'italic', fontSize: '1rem', margin: '2px 0 12px', overflowWrap: 'anywhere' }}>
                &ldquo;{reflection.latest.value}&rdquo;
              </div>
              <div style={{ fontSize: '0.72rem', opacity: 0.85 }}>{REFLECTION_COPY.footnote}</div>
            </div>
            <div>
              <button
                type="button"
                onClick={() => setReflectionDismissed(true)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#c4b89a',
                  fontFamily: "'Gentium Plus', Georgia, serif",
                  fontSize: '0.72rem',
                  letterSpacing: '0.16em',
                  textTransform: 'uppercase',
                  textDecoration: 'underline',
                  minHeight: 44,
                  padding: '10px 16px',
                  cursor: 'pointer',
                }}
              >
                {REFLECTION_COPY.setDown}
              </button>
            </div>
          </section>
        )}

        <div style={{ display: 'grid', gap: 12, width: '100%', maxWidth: 560, position: 'relative', zIndex: 1, marginBottom: 24 }}>
          {savedMyths.map(m => (
            <button
              key={m.id}
              onClick={() => chooseMyth(m)}
              style={{
                background: 'rgba(212,168,67,0.04)',
                border: '1px solid rgba(212,168,67,0.24)',
                color: '#e8c97a',
                fontFamily: "'Gentium Plus',Georgia,serif",
                padding: '18px 22px',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <div style={{ fontSize: '1.02rem', fontStyle: 'italic', marginBottom: 6 }}>{m.archetypeName}</div>
              <div style={{ fontSize: '0.72rem', color: '#a8916f', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 8 }}>
                {L[m.lineageKey as LineageKey]?.tradition ?? m.lineageKey} &nbsp;·&nbsp; {tp('time.reading_count', m.readingCount)}
              </div>
              <div style={{ fontSize: '0.82rem', color: '#c4b89a', lineHeight: 1.6, opacity: 0.85 }}>
                {m.summary.slice(0, 140)}{m.summary.length > 140 ? '…' : ''}
              </div>
              {archetypeArc[m.archetypeName] >= 2 && (
                <div style={{ fontSize: '0.66rem', color: '#a8916f', fontStyle: 'italic', marginTop: 8 }}>
                  {t('myth.arc_repeat', { ordinal: ordinal(archetypeArc[m.archetypeName]), archetype: m.archetypeName })}
                </div>
              )}
            </button>
          ))}
        </div>

        <button
          onClick={() => setPhase('lineage-select')}
          style={{
            background: 'transparent',
            border: '1px solid rgba(212,168,67,0.35)',
            color: '#d4a843',
            fontFamily: "'Gentium Plus', Georgia, serif",
            fontSize: '0.68rem',
            letterSpacing: '0.22em',
            padding: '12px 26px',
            cursor: 'pointer',
            textTransform: 'uppercase',
            position: 'relative',
            zIndex: 1,
          }}
        >
          {t('threshold.begin_new')}
        </button>

        {authEmail && (
          <div className="threshold-account-links">
            <span>{t('threshold.signed_in_as', { email: authEmail })}</span>
            <PortalDoorChoice />
            <AppWayfinding placement="footer" />
            {pairingsLink && (
              <a className="threshold-pairings-link" href="/mappings">{t('threshold.kept_pairings')}</a>
            )}
            <button className="threshold-sign-out" onClick={signOut}>
              {t('threshold.sign_out')}
            </button>
            {pairingsLink && (
              <div className="threshold-pairings-note">{t('threshold.pairings_note')}</div>
            )}
          </div>
        )}
      </div>
        </PhaseFade>
      </>
    );
  }

  if (phase === 'lineage-select') {
    return (
      <>
        <FireAtmosphere soundEnabled={soundEnabled} intensity={fireIntensity} pulse={firePulse} />
        <PhaseFade key="lineage-select">
      <div style={{
        minHeight: 'var(--vh-full)',
        background: 'transparent', // CeremonyGround (root layout) paints the floor -- keep every opening beat see-through so the fire and embers stay continuous
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: "'Gentium Plus', Georgia, 'Times New Roman', serif",
        position: 'relative',
        zIndex: 1,
      }}>
        {/* The masthead ("THE ELDER" / "Myth Diviner - Seer - Soothsayer")
            used to sit here -- a landing-page title arriving AFTER the
            seeker has already met the Elder and taken a reading at the
            front door, a hard break in the one-sitting illusion. Removed;
            LineageSelector's own invocation copy orients from here. */}
        {/* The language control is no longer rendered here: it is mounted once
            in the root layout (LanguageToggle) so it is on every screen. */}
        {recallLetter && !letterDismissed && (
          <RecallLetter letter={recallLetter} onDismiss={dismissRecallLetter} />
        )}
        <LineageSelector
          allowPersonalText={readingConfirmed}
          skipActivation={!readingConfirmed || (memberDataSettled && shouldSkipActivation({ savedMythCount: savedMyths.length, hasCoreMythStatement: !!currentMythStatement }))}
          onSelect={(key, question) => {
            setLineage(key);
            _lin.current = key;
            setThresholdQ(question);
            setPriorMythContext('');
            if (authEmail) {
              // Bounded (5s): with no crossing overlay covering this wait, a hung
              // request must not leave the seeker on a page that looks dead.
              // On timeout the council opens without the recalled context.
              const recallCtl = new AbortController();
              const recallTimer = setTimeout(() => recallCtl.abort(), 5000);
              fetch(`/api/myth/lineage-recall?lineageKey=${encodeURIComponent(key)}`, { signal: recallCtl.signal })
                .then(r => r.json())
                .then(d => { if (d?.recall) setPriorMythContext(d.recall); })
                .catch(() => {})
                .finally(() => { clearTimeout(recallTimer); setPhase('council'); });
            } else {
              setPhase('council');
            }
          }}
        />
      </div>
        </PhaseFade>
      </>
    );
  }

  // 'idle' | 'loading' | 'reading' | 'thread' | 'error' -- the original
  // inline reading UI, from before CouncilTabs existed. Provably
  // unreachable: every setPhase() call in this file was traced, and none
  // of the phases reachable from the initial state (threshold,
  // myth-choice, myth-transition, lineage-select, council) ever transition
  // into this group. ~590 lines of dead JSX removed here 2026-08-16 as
  // part of splitting CouncilTabs into its own chunk -- this dead weight
  // was shipping in Threshold's own chunk, on the critical path to
  // lineage-select, for no reason. Returns null rather than asserting
  // unreachable, so a future phase added without updating this comment
  // fails soft (blank) instead of crashing.
  return null;
}
