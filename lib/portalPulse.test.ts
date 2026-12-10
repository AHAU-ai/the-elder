// lib/portalPulse.test.ts
import assert from 'node:assert/strict';
import {
  CRACK_AT, SETTLE_AT, CRACK_JOLT_MS, CRACK_PATTERN, SETTLE_PATTERN, HOLD_PULSES, REARM_BELOW,
  duePulse, shouldRearm, crackJolt, type HoldPulseId,
} from './portalPulse';

function ok(name: string, fn: () => void) { fn(); console.log(`  ok  ${name}`); }

ok('the crack answers exactly at first yield, and only there onward', () => {
  assert.equal(duePulse(CRACK_AT - 0.001, 'pushing', new Set()), null);
  assert.equal(duePulse(CRACK_AT, 'pushing', new Set())?.id, 'crack');
  assert.equal(duePulse(CRACK_AT + 0.1, 'pushing', new Set())?.id, 'crack');
});

ok('the settle answers after the crack, in order', () => {
  const fired = new Set<HoldPulseId>(['crack']);
  assert.equal(duePulse(CRACK_AT, 'pushing', fired), null, 'crack not owed twice');
  assert.equal(duePulse(SETTLE_AT, 'pushing', fired)?.id, 'settle');
  fired.add('settle');
  assert.equal(duePulse(1, 'pushing', fired), null, 'nothing left once both fired');
});

ok('only an opening door answers; still, receding and crossed doors stay silent', () => {
  for (const mode of ['idle', 'receding', 'crossed'] as const) {
    assert.equal(duePulse(0.5, mode, new Set()), null, mode);
  }
  assert.equal(duePulse(0.5, 'auto', new Set())?.id, 'crack', 'the tap path is answered too');
});

ok('re-arm only once the door is effectively shut', () => {
  assert.equal(shouldRearm(REARM_BELOW - 0.001), true);
  assert.equal(shouldRearm(REARM_BELOW), false);
  assert.equal(shouldRearm(0.5), false);
});

ok('the jolt is a bounded blip: silent before and after, peaked inside', () => {
  assert.equal(crackJolt(-1), 0);
  assert.equal(crackJolt(0), 0);
  assert.equal(crackJolt(CRACK_JOLT_MS + 1), 0);
  const peak = crackJolt(50);
  assert.ok(peak > 0.8 && peak <= 1, `peak ${peak}`);
  assert.ok(crackJolt(200) < peak && crackJolt(200) > 0, 'decaying mid-way');
});

ok('pulse patterns are whole positive milliseconds, long enough for a motor, and knocks not buzzes', () => {
  assert.deepEqual(HOLD_PULSES.map((p) => p.id), ['crack', 'settle']);
  assert.ok(SETTLE_AT > CRACK_AT, 'settle after crack');
  for (const pattern of [CRACK_PATTERN, SETTLE_PATTERN]) {
    assert.ok(pattern.length <= 2, 'one knock, maybe with a gap -- never a train');
    for (const n of pattern) {
      assert.ok(Number.isInteger(n) && n >= 10 && n <= 60, `whole, motor-audible, short: ${n}`);
    }
  }
  assert.ok(CRACK_PATTERN[0] > SETTLE_PATTERN[0], 'the crack lands deeper than the settle');
});

console.log('portalPulse: all tests passed');
